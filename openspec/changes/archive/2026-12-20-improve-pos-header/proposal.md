# Proposal

## Why

Shopkeepers need to see which account and shop are active at the counter, especially on shared devices. The header can also give them a direct route back to checkout from reports, settings, and payment details.

Choosing a payment method explicitly makes it clear which action the checkout button will take.

## What Changes

- Show the signed-in user's Google display name at the top right, with Sign out next to it. Use their account email when a display name is unavailable, then the localized Shopkeeper label as a fallback.
- Make the active shop name larger and link it to the shop's checkout at the POS home URL.
- Keep the separate Switch shop control and accommodate long names on narrow screens and at larger text sizes.
- Put the logo, shop name, navigation links, account, Sign out, and preference controls on one row in landscape. Keep the row scrollable within the header if space runs out.
- Replace the separate payment buttons with a PayNow/Cash radio toggle and one submit button. Default to PayNow and change the button label when Cash is selected.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` gains a signed-in account header, a shop name link, and a payment method toggle on checkout.

## Impact

The change affects the POS session lookup, shared page layout, checkout form and routing, localized controls, responsive styles, and POS browser and HTTP tests.
