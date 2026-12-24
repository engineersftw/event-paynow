## Why

Payment photos cost storage and carry privacy weight, so they should reach a shop only when the operator decides. Today the feature is all or nothing: once the R2 settings exist, every shop in the deployment gets it. The operator wants to turn it on for chosen shops, with no admin screen, by patching data in Supabase. The same switch will be needed for later features, so it should not be photo-specific.

## What Changes

- Add a table `shop_features` that records, per shop, whether a named feature is on. A feature is active for a shop only when a row exists for that shop and that feature name with `enabled = true`. No row, or `enabled = false`, means off.
- Payment photos become the first feature on this switch, with the feature name `photo_upload`. It is off by default for every shop, including shops that already have photos.
- The photo controls, the photo on the payment page and the photo routes now require both the R2 settings and the shop's `photo_upload` row. Without the row the shop sees and gets exactly what it did before photos existed.
- There is no screen or API to change the table. The README documents the SQL to switch a shop on and off.
- Reset sales keeps deleting a shop's photos whatever the switch says, so turning the feature off never leaves files that a reset cannot reach.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos`: payment photos are available only to shops with the `photo_upload` feature enabled, and a general per-shop feature switch is added.

## Impact

- `apps/pos`: migration `0011` (table `shop_features`), the Drizzle schema, runtime grants (read only), one repository method, and the photo routes and payment page in `app.ts` and `view.ts`.
- Tests: the photo tests now switch the feature on per shop, with new cases for off by default, off after being on, other shops unaffected and the runtime login reading the table.
- `apps/pos/README.md`: how to find a shop id and switch a feature on or off in Supabase.
- No new setting, no deploy change, no UI. Existing photo rows and objects are kept when a shop is switched off.
