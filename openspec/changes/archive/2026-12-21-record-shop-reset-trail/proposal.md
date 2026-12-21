# Proposal

## Why

Reset sales permanently deletes every payment of a shop, and any shopkeeper of that shop can do it. Nothing records who did it or when, so a colleague's reset cannot be explained afterwards. Separately, nearly every POS test connects to the database as its owner, so a missing privilege for the restricted production login went unnoticed until a shopkeeper hit it.

## What Changes

- Record the last reset on the shop: the time and the account that confirmed it, written in the same transaction as the delete.
- Show "Last reset <date> SGT by <name>" in Store settings, in English and Simplified Chinese, once a shop has been reset.
- Add nullable `stores.last_reset_at` and `stores.last_reset_by` (migration `0008`).
- Extend the rollout test that runs as the restricted production login to cover every payment write, deactivation, settings edits, shop creation and selection, the report, the CSV, Store settings and the profile page, so a missing grant fails the build.

Out of scope: a full reset history, undoing a reset, restricting who can reset, and notifying other shopkeepers.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` — reset sales leaves a record that Store settings shows.

## Impact

Affects the shop schema (one migration), the reset repository method and route, Store settings, English and Simplified Chinese copy, the POS README, and the POS tests. The restricted login needs no new grants: `stores` already allows updates. Only the most recent reset is kept.
