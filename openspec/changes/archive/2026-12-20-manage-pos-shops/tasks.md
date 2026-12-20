# Tasks

## 1. Inactive shops

- [x] 1.1 Add migration `0006` and the Drizzle column `stores.is_active` (default true), expose it on `Shop`, add repository methods to set it for a member, and test the default on existing shops and that non-members cannot change it.
- [x] 1.2 Make `writeInShop` refuse payment writes (create, cash, amount edit, receive, void) with a localized inactive message while leaving settings, invite, remove, reactivate and reset writes allowed. Test stale forms submitted after deactivation and after reactivation.
- [x] 1.3 Filter the header dropdown to active shops, mark inactive shops on `/shops`, keep them selectable, and show an inactive notice instead of the sale form on checkout. Keep recent payments, payment details, reports and CSV readable. Add English and Simplified Chinese copy and tests, including a sole inactive shop.
- [x] 1.4 Add Deactivate and Reactivate to Store settings with the shop binding check, and cover the HTTP flow.

## 2. Reset sales

- [x] 2.1 Add `GET`/`POST /store/reset`: warning page, typed shop name, exact-match check, shop-bound form, and `DELETE FROM payments WHERE shop_id` through `writeInShop`. Test wrong or empty name, stale shop, non-member, other shops untouched, reports and recent payments empty afterwards.
- [x] 2.2 Add the Reset sales link to Store settings, with English and Simplified Chinese copy, and mention exporting the CSV first.

## 3. Integration

- [x] 3.1 Update the POS README. Verify in Chromium at 320 px with Extra large text in both languages that the new settings section, confirmation page, Inactive badges and inactive checkout notice fit without sideways scrolling. Run the POS build, Biome and the PostgreSQL-backed suite.
