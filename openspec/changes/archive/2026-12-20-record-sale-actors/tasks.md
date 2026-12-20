# Tasks

## 1. Record who created and voided

- [x] 1.1 Add `created_by` and `voided_by` to `payments` in `schema.ts`, generate migration `0004` with `pnpm exec drizzle-kit generate` in `apps/pos`, and check the SQL only adds two nullable columns with foreign keys; verify with `migrations.test.ts` (existing sales keep `NULL` and still load).
- [x] 1.2 Set `created_by = actor(scope)` in `issue()` and `voided_by = actor(scope)` in `voidPayment()`; verify in `repository.test.ts`: creator recorded, a repeated submission keeps the first creator, a void records the voider, and a void that loses to a receipt leaves `voided_by` null.

## 2. Show who acted on the payment page

- [x] 2.1 Add `actors(ids)` to the repository and show "Created by", "Received by" and "Voided by" on the payment page (name, else email, else "Shopkeeper"; omit a line with nobody recorded) with English and Simplified Chinese labels; verify in an integration test with two shopkeepers (created, received, voided, an older sale without a creator, an account without a profile).
## 3. Reports and CSV

- [x] 3.1 Extend the report queries and `ReportRow` with `created_by`, `confirmed_by` and `voided_by` (account id plus name and email per role, left joins on `accounts`, null when nobody is recorded); verify in `report-repository.test.ts` for creator, confirmer, voider, an older sale, and an account without a profile, and that totals, filters, sorting and pagination are unchanged.
- [x] 3.2 Add the three columns to the report table with English and Simplified Chinese headings and to the end of the CSV (`created_by`, `confirmed_by`, `voided_by`, name only with "Shopkeeper" as the fallback, formula-safe quoting); verify in `reports.test.ts` for the header row, column order, a name starting with `=`, an account with an email but no name (no email in the file), an empty cell for an older sale, and that the CSV still includes every matching row across pages.

## 4. Docs and checks

- [x] 4.1 Update `apps/pos/README.md` to describe the new payment page lines, report columns and CSV columns, including that the CSV carries names only; run `pnpm run check`, `pnpm --filter paynow-pos build` and the POS unit and integration tests.
