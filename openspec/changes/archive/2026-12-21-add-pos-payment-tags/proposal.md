# Proposal

## Why

Shopkeepers need to group POS sales by more than one label and correct a sale's description or tags after taking payment. Reusable shop tags make those labels easier to enter consistently and find later.

## What Changes

- Add optional multiple tags to PayNow and Cash checkout. Suggest existing shop tags when the field receives focus and as the shopkeeper types. Any shopkeeper can create a tag inline.
- Add an Edit details form for the description and tags on pending and confirmed payments. Voided payments and payments in inactive shops remain read-only.
- Show tags on payment details, Recent payments, and Reports. Let an operator filter report rows by any selected tag and include tags in the filtered CSV. Keep the top totals based on the selected dates.
- Keep existing payments valid with no tags and preserve sale retry behavior when details are edited later.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos` gains shop-scoped payment tags, editable sale details, and tag filtering and export.

## Impact

Affects POS checkout, payment details, Reports, CSV, PostgreSQL migrations and runtime grants. Existing financial fields, PayNow QR content, and receipt attribution remain intact.
