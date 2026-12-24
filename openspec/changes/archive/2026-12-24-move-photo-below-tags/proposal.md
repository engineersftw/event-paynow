## Why

On the payment page the photo currently sits right under the amount and description, above the QR and the tags. For a pending payment that pushes the QR, which the shopkeeper needs to show the customer, down the screen. The photo is supporting detail, so it belongs after the payment's own facts.

## What Changes

- Show the payment photo directly below the status, method, reference and tags block, instead of under the description.
- The Add, Replace and Remove photo controls stay where they are, after Edit details.
- Nothing else changes: the photo address, storage, limits and wording are untouched.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos`: the payment photo is shown below the tags.

## Impact

- `apps/pos/src/view.ts` (move one line in `paymentPage`) and a test for the order of the page.
- No migration, route, setting or deploy change.
