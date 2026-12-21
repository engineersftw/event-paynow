# Design

## Context

`resetSales(shop)` in `repository.ts` runs `DELETE FROM payments WHERE shop_id` inside `writeInShop`, so the delete and the session and shop locks share one transaction. `stores` already grants `UPDATE` to the restricted login. The Store settings page renders a Manage shop section (`manageSection` in `view.ts`) with the reset link. Most tests connect as the database owner; only `rollout.test.ts` uses the restricted login.

## Goals / Non-Goals

**Goals:** Make a reset attributable; make a missing production grant fail a test.

**Non-Goals:** History of resets, a separate audit table, permissions, or undo.

## Decisions

### Two columns on `stores`, not an audit table

`stores.last_reset_at timestamptz` and `stores.last_reset_by uuid` (foreign key to `accounts`, nullable) answer "who and when" for the latest reset, which is the practical question. A history table would add a table, grants, a query and a view for a rare action. If a full history is wanted later, these columns can seed it.

### Write inside the existing transaction

`resetSales(shop, actor)` runs the delete, then `UPDATE stores SET last_reset_at = now(), last_reset_by = $actor`, both through the same `repo.db` that `writeInShop` supplies. A failure rolls both back, so there is never a record without a delete or the reverse. A zero-payment reset still records, since the shopkeeper did confirm one.

### Show it in the Manage shop section

`GET /store` loads `lastReset(shop)` with a join to `accounts` and passes it to `manageSection`, which prints one muted line under the Reset sales text using the existing timestamp formatter (Singapore time), the name, then email, then the localized Shopkeeper label. Copy lives in `locale.ts` in both languages. The line is escaped.

### Make the restricted-login test broad

`rollout.test.ts` already builds the restricted role with `grantRuntimeAccess`. Its shared-shops test now also issues, edits, receives, voids and cash-records payments, toggles inactive, edits and creates shops, selects a shop, and loads the report, CSV, Store settings and profile. Any route that needs a privilege the grants lack returns an error and fails the test. This was checked by removing the `stores` update grant: both rollout tests failed.

## Risks / Trade-offs

- Only the latest reset is kept. A second reset hides the first. Acceptable for now, and the log line in the platform logs does not replace a history.
- The record names the account at reset time. If the shopkeeper later leaves the shop their name remains, since the foreign key points at the account, not the membership.
- The broad rollout test is longer and slower than a unit test, but it is the only test that models production privileges.

## Migration Plan

Run migration `0008` (two nullable columns, one foreign key) with the release. No backfill, no grant change. The previous release ignores the columns, so rollback is safe.
