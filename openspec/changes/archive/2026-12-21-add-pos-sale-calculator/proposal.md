# Proposal

## Why

Shopkeepers sometimes need to add several item prices or multiply a unit price by a quantity before entering a sale total. A calculator beside Amount lets them do that without leaving checkout or retyping the result.

## What Changes

- Add a small calculator icon button beside Amount on signed-in New sale checkout.
- Open a modal with a numeric keypad and basic arithmetic for touch and keyboard use.
- Use **Apply amount** to fill the Amount field with a valid SGD total and close the modal. Closing or cancelling leaves the draft amount intact.
- Keep the calculator available for both PayNow and Cash sales, with English and Simplified Chinese labels.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos` adds a checkout calculator that transfers its result to the sale draft.

## Impact

Affects the checkout template, a checkout-only browser script, styles, localized copy, tests, and the POS guide. It needs no database changes or new server endpoint.
