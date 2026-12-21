# Tasks

## 1. Data and access

- [x] 1.1 Add repository methods `shopTags(shop)` (label, id, sale count), `addTag`, `renameTag` (label and key, refusing a key owned by another tag) and `deleteTag` (links, then tag, in one transaction), all scoped to the shop.
- [x] 1.2 Grant the runtime login UPDATE on `shop_tags (label, key)` and DELETE on `shop_tags` in `runtime-access.ts`.

## 2. Routes and pages

- [x] 2.1 Add `POST /store/tags` (add), `POST /store/tags/:id` (rename, 422 on collision or invalid name keeping the typed value), `GET` and `POST /store/tags/:id/delete` inside `writeInShop`, with the same shop-field and inactive-shop handling as the other Store settings writes.
- [x] 2.2 Render the Tags section in Store settings (list with counts, add form, rename and delete controls; read-only with a note when inactive) and the delete confirmation page, in English and Simplified Chinese. Keep it usable at 320 px and Extra large text.

## 3. Tests and documentation

- [x] 3.1 Integration tests for add, duplicate add, rename, rename collision, delete with sales, the picker and report filter afterwards, inactive shop, and non-member refusal. Extend `rollout.test.ts` to run the new routes under the restricted login and confirm it fails without the new grants. Add a 320 px Extra large overflow check.
- [x] 3.2 Update the POS README (Store settings tags, runtime privileges) and run the POS build, Biome and the PostgreSQL-backed suite.
