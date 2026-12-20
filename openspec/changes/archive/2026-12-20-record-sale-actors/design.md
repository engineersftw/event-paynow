# Design

## Context

`payments` already has `received_by` (set in `receive()` from `actor(scope)`, which is the signed-in account in both the single-owner and the shared-shop scope). `issue()` writes only the shop or owner id, and `voidPayment()` writes only `voided_at`. Account `name` and `email` exist since the `improve-pos-navigation` change. See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:**
- Record creator and voider atomically with the action, like `received_by`.
- Show them on the payment page with no new routes.

**Non-Goals:**
- Who edited an amount, sorting or filtering by person, backfilling old sales.

## Decisions

1. **Two nullable columns with foreign keys to `accounts`.** `created_by` and `voided_by`, added by migration `0004`; both safe for the running version. No foreign key to `shop_members`, because the earlier composite key was dropped so removing a member keeps history. Alternative: an audit-log table. Rejected as heavier than three columns for the same question.
2. **Reuse `actor(scope)`.** `issue()` inserts `actor(scope)` into `created_by`, and `voidPayment()` sets `voided_by = actor(scope)` in its guarded `UPDATE`. A repeated checkout hits `ON CONFLICT DO NOTHING` and returns the first row, so the first creator stays.
3. **Names are read on the payment page only.** One query, `actors(ids)`, selects `name` and `email` of the distinct ids on the page. The view maps name, then email, then `unnamedShopkeeper`. Alternative: join in `payment()`. Rejected so lists and reports stay unchanged.
4. **Missing means no line.** Old sales have null creators; the view omits the line instead of showing "Unknown".

5. **Reports read names in the same query.** The report and CSV queries (`reportColumns`, `report()`, `reportBatches()`) left-join `accounts` three times and return each person's `name` and `email` (null when nobody is recorded), so rows need no second lookup and the CSV keeps streaming in batches. `ReportRow` gains, per role, the account id plus `*_name` and `*_email` (`created_by`, `created_by_name`, `created_by_email`, and the same for `confirmed_by` and `voided_by`); `reportPerson()` turns them into text. The table shows name, else email, else "Shopkeeper"; the CSV shows name, else "Shopkeeper", so emails never reach the file. The payment page keeps `actors(ids)`; the display rule is stated twice, so keep both in one SQL or helper if it grows.
6. **CSV columns are appended.** `created_by`, `confirmed_by`, `voided_by` come after `confirmed_at`, so anyone reading by position is not affected. Names only, no emails, through the same formula-safe quoting as descriptions, because a Google profile name is user-controlled text.

## Risks / Trade-offs

- [A removed member's name and email stay visible to the shop] → intended: it is the audit record; only members of that shop see it.
- [Old sales lack a creator] → documented; no backfill because the data does not exist.
- [A CSV file leaves the app with names in it] → names only, no emails; only members can download it, as with totals; stated in the README.
- [The report table gets three more columns] → it already scrolls sideways on narrow screens.
- [A second query on the payment page] → one indexed lookup of at most three ids.

## Migration Plan

Migration `0004` adds `created_by` and `voided_by` (nullable, with foreign keys). Roll back by redeploying the previous build; the columns are ignored.
