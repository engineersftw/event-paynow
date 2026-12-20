# Proposal

## Why

The POS records who confirmed a sale (`received_by`) but not who created or voided it. In a shop with several shopkeepers a dispute such as "who cancelled this sale?" cannot be answered, and shared-shop sales have no creator at all.

## What Changes

- Add nullable `created_by` and `voided_by` (account ids) to `payments`. Set them to the signed-in account in the same statements that create and void a sale, so a lost race records nobody.
- Show "Created by", "Received by" and "Voided by" on the payment page: the Google name, else the email, else "Shopkeeper".
- Sales made before this change have no creator or voider recorded and show no such line.
- Add the same three people to the report table (Created by, Confirmed by, Voided by) and to the end of the CSV download as `created_by`, `confirmed_by` and `voided_by`, so the existing columns keep their positions. The CSV carries the Google name only, never the email ("Shopkeeper" when there is no name).
- Out of scope: who edited an amount, sorting or filtering by person, and changing `received_by`.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `paynow-pos`: sales record and show who created, received and voided them.

## Impact

- `apps/pos/src/schema.ts`, `repository.ts`, `app.ts`, `view.ts`, `locale.ts`; migration `0004` adds two nullable columns.
- Tests in `apps/pos/test` (repository, shops or checkout, void, migrations); `apps/pos/README.md`.
- `report.ts`, `report-csv.ts`, the report queries and the report page also change; `report-repository.test.ts` and `reports.test.ts` need updates.
- Shop members see the name and email of whoever acted, including members who have since left. The CSV is a file that can leave the app, so it carries names only.
