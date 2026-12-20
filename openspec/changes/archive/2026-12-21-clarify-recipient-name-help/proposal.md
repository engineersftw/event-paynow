# Proposal

## Why

The Name shown to payers field currently asks for "the name they expect, such as your business name". Since 6 June 2026 payers' banking apps show the payee's bank-registered name, with some letters of an individual's name hidden by X, and a business paid through a UEN in full. A trading name that differs from the registered name will not match what the payer sees, which defeats the check the field exists for.

## What Changes

- Change the help text under the field, in English and Simplified Chinese, to ask for the name the bank has on record for the PayNow number or UEN, and to explain that payers' banking apps compare against it and hide some letters of an individual's name with X.
- No change to validation, storage, the payment page or any behaviour. No masking or preview is added.

Out of scope: a "what your bank will show" preview (no bank publishes a masking rule), checking the name against the bank, and changing existing shops' saved names.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` — guidance shown with the recipient name field.

## Impact

Affects the field's help text in `apps/pos/src/locale.ts`, one POS README sentence, and a test. No data or route changes.
