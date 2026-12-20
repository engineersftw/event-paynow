# Design

## Context

Shops live in `stores`; payments reference them by `shop_id`. Shared-shop writes run through `writeInShop`, which locks the session's active shop in a transaction. Quick selection and the header list come from `repository.shops(account)` placed in the request view context. The app is server-rendered under a strict CSP, so confirmation must be a form, not a script dialog.

## Goals / Non-Goals

**Goals:** Safe, no-JavaScript reset; a read-only inactive state enforced on the server; reuse of the existing shop locking and selection.

**Non-Goals:** Solo mode, deleting shops, owner-only permissions, undo or archiving of reset payments.

## Decisions

### Inactive is a column, enforced in the write path

Add `stores.is_active boolean NOT NULL DEFAULT true` in migration `0006`. Old releases ignore it, so the migration is backward compatible and existing shops stay active. `Shop` gains `is_active`; `shops()` and `shop()` return it. Rejection lives in `writeInShop`: after locking the shop it re-reads `is_active` (a `FOR SHARE` row read in the same transaction) and throws `ShopInactive` for payment writes. Because form submissions already go through `writeInShop`, stale forms are refused too. Settings, invite, remove-member, reactivate and reset use a variant that does not apply the inactive check. `issue`, `editAmount`, `receive` and `voidPayment` callers use the checked variant. A shopkeeper who reactivates or deactivates gets the change at once; no session state is cached.

### Header and `/shops`

The header list filters to `is_active`. `/shops` lists every shop; inactive ones carry a localized Inactive badge. `POST /shops/select` stays allowed for inactive shops so they can be explored; the redirect goes to checkout, which shows an inactive notice with a link to Store settings and reports instead of the sale form. The auto-open of a sole shop works for inactive shops too.

### Reset needs a typed confirmation page

`GET /store/reset` renders a warning and a form asking for the exact shop name, bound to the shop id like other shop forms. `POST /store/reset` goes through `writeInShop` (unchecked variant), compares the typed name to the current name, and runs `DELETE FROM payments WHERE shop_id = $1`. A mismatch re-renders the page with an error (422) and deletes nothing. Success redirects to `/store` with the shop unchanged. A GET never deletes anything. Payments have no dependent tables, so the single delete is atomic.

### Settings page

Store settings gains a danger section after Shopkeepers: Deactivate or Reactivate (a form with `shop` binding) and a Reset sales link. Both actions are plain POST forms with the existing CSRF-style same-origin handling and shop-binding check (`matchesShop`).

## Risks / Trade-offs

- Reset is irreversible. Mitigation: typed name, separate page, no GET side effect, clear wording that reports and CSV exports lose the data. Download the CSV first is mentioned on the page.
- Any member can reset or deactivate. This matches current invite and remove powers; an owner role would need a larger change.
- An inactive shop can stay the session's active shop, so the header may show an active name that is not in the dropdown. Acceptable and clearer than silently switching.
- Pending QR codes already shown for a shop can still be paid at the bank after deactivation or reset; the POS just cannot record them.

## Migration Plan

Deploy the migration (adds a defaulted column) before the new code; the previous release keeps working. Rollback to the previous release leaves inactive shops writable again, which is acceptable.
