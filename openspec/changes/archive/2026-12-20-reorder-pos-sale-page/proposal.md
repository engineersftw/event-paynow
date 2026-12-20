# Proposal

## Why

On a phone, the sale page spends its first screen on the status badge, payment method and reference before showing what the customer owes. The amount and the description are what the shopkeeper and customer check first, and the QR code should come right after them.

## What Changes

- On the payment page, show the amount and the description directly under the shop name, before anything else.
- Move the status badge, payment method and reference below the QR code, as one compact details group.
- Keep the QR, bank-check note, Mark as received button, Edit amount and Void actions working as they do now. Pages without a QR (received, cash, voided, or an inactive shop) show the same details group below the amount and description.

Out of scope: report and recent-payment layouts, wording changes, and the checkout page.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` — order of information on the payment page.

## Impact

Affects the payment page markup and styles in `apps/pos/src/view.ts` and its browser tests. No data, route, or copy changes.
