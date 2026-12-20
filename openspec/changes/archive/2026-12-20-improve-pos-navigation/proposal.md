# Proposal

## Why

On a phone the POS header stacks a two-button language switch, three underlined links and Sign out, and it is not clear that the shop name opens the shop list. Shop links in "Choose a shop" sit too close to tap safely, and staff management is spread over an invite page with no way to see or remove shopkeepers.

## What Changes

- Replace the English / 简体中文 buttons with one dropdown at the top right: a globe icon and the label `EN` or `中`.
- Show the active shop name as plain text with a separate "Switch shop" control (icon and label) next to it, for users in shared-shop mode.
- Move "Invite a shopkeeper" from the header into Store settings; remove it from the header.
- Add a shopkeeper list to Store settings: name and email, date joined, "You" marker, with Remove for others and Leave for yourself. The last member cannot be removed or leave.
- Render each shop in "Choose a shop" as a full-width button with space between them.
- Store the Google name and email of each account (sign-in asks for the `profile` and `email` scopes) and refresh them at every sign-in.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `paynow-pos`: language selector presentation, shop switching affordance, invitations moving to Store settings, shopkeeper list with remove and leave, shop choice buttons.

## Impact

- `apps/pos/src/view.ts`, `app.ts`, `locale.ts`, `repository.ts`, `identity.ts`, `schema.ts`; new Drizzle migration adding nullable `name` and `email` to `accounts`.
- Google sign-in requests more scopes; the consent screen text changes.
- Tests in `apps/pos/test` (shops, invitations, locale, auth) and `apps/pos/README.md`.
- Not affected: payments, QR generation, the Telegram bots.
