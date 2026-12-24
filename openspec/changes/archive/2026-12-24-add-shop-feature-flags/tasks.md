# Tasks

## 1. Feature switch

- [x] 1.1 Add migration `0011` for `shop_features (shop_id, feature, enabled)` with primary key `(shop_id, feature)` and a foreign key to `stores`, the Drizzle schema entry, and `SELECT` on it in the grant list of `runtime-access.ts`, so the same migrate run (`migrate.ts`, which calls `grantRuntimeAccess` right after the migrations) grants it to the runtime login and verifies it.
- [x] 1.2 Add a feature-name constant (`photo_upload`) and a repository method `featureEnabled(scope, feature)` that returns true only for a row with `enabled = true`, using `shopOf(scope)` for the shop.

## 2. Gate the photo feature

- [x] 2.1 Add a `photosOn(scope)` helper (R2 configured and the shop's `photo_upload` on) and use it in the photo GET, upload and remove handlers (answering `notFound` when off) and in `showPayment` so the view gets `photo` only when on. Keep Reset sales deleting stored photos whenever the R2 client exists.

## 3. Tests and documentation

- [x] 3.1 Update the photo tests to switch the feature on for their shop through a helper, and add cases: off by default (no controls, no photo, upload and view refused), on for one shop and off for another, set to false hides without deleting and true restores, and Reset deletes photos while the feature is off. Extend the runtime-login rollout test to read `shop_features`, and confirm it fails without the new grant. Add a check that `grantRuntimeAccess` reports `shop_features` as missing when the runtime login lacks `SELECT` on it.
- [x] 3.2 Document in `apps/pos/README.md` how to list shops and switch a feature on or off in Supabase, with the exact `photo_upload` name, and say the table has no screen. Run the POS build, Biome and the PostgreSQL-backed suite.
