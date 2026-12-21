# Tasks

## 1. Reset trail

- [x] 1.1 Add migration `0008` and the Drizzle columns `stores.last_reset_at` and `stores.last_reset_by`. Record the actor and time in `resetSales` inside the reset transaction, and add `lastReset(shop)` to read it with the shopkeeper's name and email.
- [x] 1.2 Show the record under Reset sales in Store settings with English and Simplified Chinese copy and the Singapore-time formatter. Test no record before a reset, the record after one in both languages, the stored account id, and replacement by a later reset.

## 2. Production-grant coverage

- [x] 2.1 Extend the restricted-login rollout test to cover payment edits, receipts, voids, cash sales, deactivation and reactivation, settings edits, shop creation and selection, the report, the CSV, Store settings and the profile page. Confirm it fails when a needed grant is removed.

## 3. Documentation and verification

- [x] 3.1 Update the POS README for the reset record, migration `0008` and the full list of runtime privileges. Run the POS build, Biome and the PostgreSQL-backed suite.
