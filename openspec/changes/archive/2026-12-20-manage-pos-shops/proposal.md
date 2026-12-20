# Proposal

## Why

Shops accumulate test and old sales, and shopkeepers have no way to start fresh. Shops that are no longer trading also stay in the header switcher forever. Shopkeepers need to wipe a shop's sales safely and retire a shop without losing its history.

## What Changes

- Add **Reset sales** to Store settings (shared shops only). It permanently deletes every payment of the shop after a separate confirmation page that requires typing the shop name. The shop, its settings and its shopkeepers are kept.
- Add **Deactivate shop** and **Reactivate shop** to Store settings. An inactive shop is left out of the header shop dropdown but stays in `/shops`, marked Inactive. It can be opened and explored (checkout page notice, recent payments, payment details, reports, CSV, settings, shopkeepers) but accepts no new or changed transactions: no QR, no cash sale, no amount edit, no receive, no void.
- Add `stores.is_active` (default true) by a backward-compatible migration.

Out of scope: solo mode (`POS_SHARED_SHOPS` off), deleting a shop, restricting these actions to a shop owner, undoing a reset.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` — shop reset, shop deactivation and reactivation, and the header dropdown and shop list behaviour for inactive shops.

## Impact

Affects the shop schema (one migration), repository, settings page, `/shops`, header dropdown, checkout and payment write routes, English and Simplified Chinese copy, the POS README and tests. Any shopkeeper of a shop can reset or deactivate it, matching today's invite and remove powers.
