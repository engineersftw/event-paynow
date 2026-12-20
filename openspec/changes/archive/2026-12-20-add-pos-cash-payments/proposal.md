# Proposal

## Why

Shopkeepers who take physical cash need to record those sales alongside PayNow sales so checkout history and daily takings reflect what the shop received.

## What Changes

- Offer PayNow and Cash at checkout, with PayNow as the default action. Shops complete the existing PayNow setup before using either method.
- Record Cash as confirmed immediately, with the amount, optional description, reference, time and shopkeeper saved together. Cash records carry no QR.
- Show the method in recent payments, transaction detail and reports. Include confirmed Cash in billed and confirmed totals and append the payment method to CSV exports.
- Classify existing sales as PayNow so their records and checkout flow continue to work.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` gains Cash checkout, payment method tracking and Cash reporting.

## Impact

The change affects the POS checkout, payment repository, PostgreSQL schema and runtime grants, localized views, report CSV, landing page and POS tests.
