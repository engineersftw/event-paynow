# Proposal

## Why

The POS currently ties each shop and its payments to one Google account. A physical counter may be staffed by several people, and the same shopkeeper may operate more than one shop.

## What Changes

- Let a signed-in user create several shops, each with its own PayNow settings and payment history.
- Show the active shop in the POS and offer a switcher listing the shops the signed-in user belongs to.
- Let any shop member create a one-time invite link. The recipient signs in with Google and accepts the invitation to get the same access as existing shopkeepers, including changing shop settings and inviting others.
- Scope checkout, payment history, QR access, and payment actions to the relevant shop and its members. Preserve existing shops, payment references, and receipt records during migration.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` covers shared shop membership, invitations, multiple shop profiles, active-shop selection, and shop-scoped payments.

## Impact

The change affects POS sign-in, navigation, shop settings, checkout, and payment authorization in Express. It adds Drizzle migrations, updates the Supabase runtime grants, and extends the PostgreSQL and Chromium tests in the POS CI job.
