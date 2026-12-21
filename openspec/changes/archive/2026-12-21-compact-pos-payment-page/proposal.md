# Proposal

## Why

Checkout can hide the header and uses tight padding, so the sale form fits a phone screen. The payment page that follows, the one a customer scans, still shows the full header and the standard card padding. On a phone the QR code is pushed down and often needs scrolling, and a shopkeeper who hid the header at checkout sees it come back.

## What Changes

- Give the payment page the same collapsible header as checkout: a Hide header and Show header control, using the same stored preference, so hiding it at checkout also hides it on the payment page and the reverse.
- Tighten the payment page's vertical spacing: less padding in the payment card, a 1 rem gap under the expanded header, and a smaller outer margin, so the amount, recipient and QR sit higher.
- When the header is collapsed, keep the floating Show header control clear of the shop name and amount.
- Keep every other page (reports, settings, shop list, Profile, void confirmation, landing) on the regular header.

Out of scope: changing the payment card's width, the QR size, the order of its contents, or the checkout page itself.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` — the payment page joins checkout in using the collapsible header and compact spacing.

## Impact

Affects the payment page markup and styles in `apps/pos/src/view.ts`, the payment route's Content-Security-Policy in `apps/pos/src/app.ts` (a script nonce), the POS README, and the browser tests. No data, route, copy or migration changes; the existing Hide header and Show header labels are reused.
