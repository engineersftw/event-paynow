# Proposal

## Why

A customer scanning a PayNow QR from a shop's screen cannot tell whether the QR belongs to the shop in front of them. Showing the recipient's name beside the QR, with a prompt to check it, gives payers a way to catch a wrong or tampered QR before they pay.

## What Changes

- Add a required **Name shown to payers** field to Store settings and shop creation (1 to 80 characters), separate from the shop name used inside the POS.
- On a pending PayNow payment page, show that name directly below the QR code, large and readable, with a localized note asking the payer to confirm the name before paying.
- Save the name on each payment when it is issued, so a later edit does not change the name shown for QRs already issued, as with the PayNow destination today.
- Add a nullable `stores.recipient_name` and `payments.recipient_name` by a backward-compatible migration. Existing shops keep working without a name: their payment pages omit the name and the note, and checkout shows a notice linking to Store settings until one is saved.

Out of scope: verifying the name against the bank's registered name, putting the name inside the QR payload, printing it on receipts or reports, and blocking sales for existing shops that have no name yet.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` — shop settings gain a required recipient name; the payment page shows it with a check-the-recipient note.

## Impact

Affects the schema (one migration), repository, store form and checkout notice, payment page, English and Simplified Chinese copy, the POS README and tests. Applies to both single-shop and shared-shop modes. No change to the QR payload.
