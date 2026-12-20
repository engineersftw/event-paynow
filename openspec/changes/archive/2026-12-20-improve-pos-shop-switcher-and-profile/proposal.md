# Proposal

## Why

Shopkeepers who work across several locations currently have to open a separate page just to change shops. A compact shop dropdown makes switching quicker, and a dedicated Profile page keeps account details and Sign out within reach while freeing space in the header.

## What Changes

- Replace the header's Switch shop link with an icon-only dropdown matching the language and text-size controls. Give it a localized tooltip and accessible name, list the signed-in user's shops, mark the active one, and make the final item a link to the full shop list at `/shops`.
- Selecting a different shop from the dropdown opens that shop's checkout.
- Replace the header's account name and Sign out action with a Profile icon link. Add a signed-in Profile page at `/profile` that shows the current user's name and offers Sign out in smaller text.
- Keep the active shop name as a checkout link and retain the single-row landscape header.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` — quick shop selection and access to the signed-in profile and sign-out action.

## Impact

Affects the POS header, shop navigation, signed-in account views, English and Simplified Chinese copy, and POS documentation and tests. The change uses the existing account, session and shop membership data.
