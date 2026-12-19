# Proposal

## Why

Shopkeepers need a way to identify sales in recent payments and correct mistakes at the counter. The POS currently issues a fixed-amount QR and lets the shopkeeper record receipt, but a wrong amount or unwanted sale requires starting over and leaves the old entry on the home page.

## What Changes

- Add an optional description at checkout and show it on the shopkeeper's payment detail and home page. Keep the description inside the POS and preserve the existing reference in the PayNow payload.
- Let the owner correct the amount of a pending transaction. Keep the same transaction and reference, and have the POS display a replacement QR with the corrected amount.
- Let the owner void a pending transaction after confirmation. Keep its record, remove its QR from the POS, and exclude it from the home page's recent payments.
- Apply editing and voiding only to pending transactions, as confirmed by the user. Received transactions remain available in recent payments.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` gains optional transaction descriptions, pending amount correction, and a void action that filters the home page's recent payments.

## Impact

The POS checkout form, payment detail, recent list, owner-scoped routes, and PostgreSQL payment records are affected. A forward Drizzle migration will support existing data. The POS will continue to use the shared PayNow QR library and its own payment routes. This change does not introduce bank-side cancellation or refunds.
