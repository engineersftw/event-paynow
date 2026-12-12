# Proposal

## Why

A shopkeeper needs a fast way to present a fixed-amount PayNow QR at the counter and record receipt after checking their banking app. A standalone browser app makes that workflow available directly at the till.

## What Changes

- Create a separately deployable POS web app with Google sign-in as the first social provider.
- Let each shopkeeper set up one store with a display name and a PayNow-registered UEN or Singapore mobile number.
- Let the shopkeeper enter an SGD amount, generate a scannable QR with a unique payment reference, and mark that payment as received using the button below the QR.
- Save accounts, store settings, sessions and payment records in a new dedicated PostgreSQL database. Let shopkeepers reopen recent payments after a reload or sign-in.

## Capabilities

### New Capabilities

- `paynow-pos` — Store sign-in and setup, counter QR issuance, and manual receipt recording.

### Modified Capabilities

## Impact

The POS has its own app deployment, Google OAuth client, PostgreSQL database, migrations and credentials. It can share the repository's SGQR and amount utilities. The first release covers individual shopkeepers and manual receipt recording. Bank reconciliation, refunds, inventory, cashier roles and multi-store administration are outside this proposal.
