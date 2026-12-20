# Tasks

## 1. Header: language dropdown and shop switch

- [x] 1.1 In `view.ts` `page()`, replace the language buttons with a `<details>` dropdown (inline globe SVG, `EN` / `中` label, panel with the two language buttons, `aria-current` on the active one), CSS in `stylesheet`; verify by extending `locale.test.ts` for the markup, the language post in each locale and the accessible name.
- [x] 1.2 Render the active shop name as plain text with a separate "Switch shop" link (icon and label) to `/shops`; remove the "Invite a shopkeeper" header link; verify in `shops.test.ts` that the header has no `/shop/invite` link and has the switch link.
- [x] 1.3 Check the header at 320 px with Playwright (the unit/integration setup already uses it) so it does not wrap into more than two rows; verify with a screenshot assertion on the header height.

## 2. Shop list buttons

- [x] 2.1 Style the "Choose a shop" entries as full-width buttons at least 44 px high with a gap; keep `aria-current` on the active shop; verify in `shops.test.ts` and by the 320 px screenshot.

## 3. Account name and email

- [x] 3.1 Add nullable `name` and `email` to `accounts` in `schema.ts`, generate the Drizzle migration with `pnpm --filter paynow-pos db:generate`, and drop `payments_shop_receiver_fkey` in it by hand; verify with `migrations.test.ts` (migrates from the baseline and from a legacy database, existing rows keep their data).
- [x] 3.2 Request `openid profile email` in `identity.ts`, return `name` and `email` from the claims, and upsert them in `repository.account()`; verify in `auth.test.ts` with a fake identity provider that supplies and omits them.

## 4. Shopkeeper management in Store settings

- [x] 4.1 Add `members(shop)` and `removeMember(actor, shop, target)` to the repository (transaction, last-member guard, null the target's sessions' `active_shop_id`); verify in `repository.test.ts` for removal, leaving, the last-member refusal, a non-member actor, and two concurrent removals leaving one member.
- [x] 4.2 Render the member list (name, email, join date, "You", Remove / Leave) and the invite action inside `storePage` for shared shops, with the new `GET /store/members/:account/remove` confirmation and the POST handler under `writeInShop` / `matchesShop`; redirect `GET /shop/invite` to `/store`; verify in `shops.test.ts` and `invitations.test.ts` (list, remove, leave, forged last-member request, shop changed in another tab, removed user loses access, received payments keep history).
- [x] 4.3 Add English and Simplified Chinese copy for every new string; verify `locale.test.ts` finds no missing key.

## 5. Docs

- [x] 5.1 Update `apps/pos/README.md` (Google scopes, Store settings members and invites, the migration) and the POS lines in `AGENTS.md`; run `pnpm run check` and `pnpm --filter paynow-pos build` and the unit and integration tests.
