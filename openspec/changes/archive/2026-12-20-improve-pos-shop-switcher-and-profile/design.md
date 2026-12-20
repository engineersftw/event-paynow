# Design

## Context

The shared POS renderer places the active shop and Switch shop link in signed-in navigation. Language and text size use disclosure controls outside the landscape scroll area. Authentication already resolves the account's Google name and email. The shop picker lists memberships and posts to `/shops/select`, which validates the target and updates the session.

## Goals / Non-Goals

**Goals:** Reuse the session profile, shop selection and responsive header. Keep selection and sign-out available without JavaScript.

**Non-Goals:** Account editing, changes to shop permissions, and database schema changes.

## Decisions

### Reuse the shop picker for direct selection

Render the switch icon as a disclosure trigger in the header controls, using the visual treatment and keyboard behavior of the preference dropdowns. Provide a localized Switch shop tooltip on hover and keyboard focus and use the same text as the accessible name. Use ordinary form buttons and a link inside the disclosure so standard keyboard navigation works.

Populate the control from the signed-in user's membership-scoped shop list, in the same order as the full picker. Resolve that list at most once per applicable HTML request and reuse it when the page also shows the full picker. Keep this work off QR and CSV responses. The active entry is marked visually and for assistive technology. The final item links to `/shops`, including when the account has no shops.

Use the existing `POST /shops/select` action for dropdown selections and let its default redirect open the selected checkout. This keeps session and membership validation in one place. Existing payment and settings forms carry their original shop and still receive a conflict if the shop has changed. Keep the dropdown panel outside the landscape clipping region and give it a viewport-bounded width and a vertically scrollable option list.

### Use an authenticated profile page

Place a localized Profile icon link in the signed-in header. Route `GET /profile` through the existing authentication guard in both shop modes, with no shop setup or selection prerequisite. Render the trimmed Google name from the authenticated view context and reuse the email and localized Shopkeeper fallbacks. Use the existing HTML escaping and no-store response behavior. Add `/profile` to the safe return paths for language and text-size changes.

Render Sign out as a smaller, link-styled submit button with a clear focus indicator and a usable touch target. Reuse `POST /auth/sign-out` so only an explicit action ends the session. The Profile icon remains the only account control in the header.

## Risks / Trade-offs

- Shop names are user-entered and the membership list can be long. Escape and wrap names, test Extra large text in both languages, and ensure the last menu item remains reachable.
- A second tab can display stale membership or shop selection. Check membership again when processing a switch and preserve the current stale-form guards.

## Migration Plan

Ship through the existing POS release workflow. The profile and dropdown reuse existing data and session endpoints, so this change needs no database migration or new configuration.
