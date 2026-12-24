## Context

Photo routes are registered in `createApp` only when `photos` (the R2 client) exists, and the payment page passes `photo` to the view only in that case. The feature therefore applies to every shop in the deployment. A shop is a row in `stores`; in single-shop mode the shop is the owner's one `stores` row, and the repository already resolves it with `shopOf(scope)`. The runtime database login gets its privileges from `runtime-access.ts`, and `rollout.test.ts` runs the app under that login.

## Decisions

- **One generic table.** `shop_features (shop_id uuid references stores(id), feature text, enabled boolean not null, primary key (shop_id, feature))`. Free-text `feature` with no CHECK, so adding a feature never needs a migration; the allowed names live in code as a constant (`photo_upload` first). A typo in a patch then simply leaves a feature off, which is the safe direction. `ON DELETE CASCADE` is not needed because shops are not deleted today; the key is a plain reference.
- **Off unless a true row exists.** The query is `SELECT enabled FROM shop_features WHERE shop_id = <shop> AND feature = $2`; the feature is on only when a row comes back with `enabled = true`.
- **Read per request, no cache.** One indexed primary-key lookup on the payment page and on each photo route. Patching Supabase then takes effect on the next request with no deploy and no restart, which is what the operator wants. A cache would need invalidation for no real gain at this load.
- **Two gates.** The photo routes are registered whenever the R2 client exists, because a route cannot be added later. Each handler first asks for the shop's switch, and answers with the same "payment not found" response when it is off (`notFound`). The payment page passes `photo` to the view only when both are true. The upload, replace, remove and view paths all use one helper, `photosOn(scope)`, so none can skip it.
- **Reset ignores the switch.** `resetSales` still collects and deletes the shop's object keys whenever the R2 client exists, so a shop that was switched off cannot be left with files that nothing will ever remove.
- **Switching off hides, never deletes.** Rows and objects stay, so switching back on restores the photos. Deleting is a separate, deliberate action.
- **Granted in the migration run, not in the SQL file.** The runtime login has a different name in every deployment, so `0011_*.sql` cannot name it. This project grants through `grantRuntimeAccess` (`runtime-access.ts`), which `migrate.ts` calls right after the migrations in the same run (the release's "Apply Supabase migrations and verify runtime grants" step). Adding `shop_features` to the grant list there makes that run grant `SELECT` and then check that the runtime login really holds it; if it does not, the migrate step fails and the release stops before the new code is published.
- **Read-only for the app.** The runtime login gets `SELECT` on `shop_features` only. The table is changed through Supabase by the operator, using the owner role.
- **Documentation instead of an interface.** The README gives the SQL to list shops (`SELECT id, display_name FROM stores`), switch a feature on with an upsert, and switch it off.

## Risks / Trade-offs

- A typo in the feature name or shop id leaves the feature off with no error. The README shows the exact name and a query to list what is switched on.
- A free-text feature name is not validated by the database. Only the code's constant is ever read.
- One extra query per payment page when R2 is configured. It is a primary-key read on a tiny table.
- Rows reference `stores`, so the patch needs the shop id, which the POS does not show anywhere. The README query covers it.
