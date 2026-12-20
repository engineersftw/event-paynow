# Tasks

## 1. Account header

- [x] 1.1 Read the authenticated profile with the existing session lookup in both shop modes. Verify display name, email fallback, localized Shopkeeper fallback and isolation between two authenticated sessions in POS HTTP tests.
- [x] 1.2 Render the account label and Sign out together in the shared top bar. Verify the profile is escaped, keyboard sign-out ends the session, and the signed-out page contains no identity or sign-out control.

## 2. Shop navigation

- [x] 2.1 Render the authorized active shop name as a larger checkout link and keep Switch shop separate. Update the POS README and verify navigation from reports, settings and payment detail, including after a shop switch.
- [x] 2.2 Verify long account and shop names at a 320 px viewport and Extra large text in English and Simplified Chinese. Check that the header fits, the shop link is larger than nearby navigation links, and the account, shop and preference controls are reachable.
- [x] 2.3 Put the header items on one row in landscape. Verify rotation, a phone-sized landscape viewport, and constrained width with Extra large text. Check one-row alignment, header-only overflow, focus order and usable language and text size dropdowns.

## 3. Payment method toggle

- [x] 3.1 Add the native PayNow/Cash radio toggle and a single localized submit button. Update the POS counter guide and verify PayNow defaults, keyboard selection, label changes, switching back, and preservation of amount and description in Chromium without JavaScript.
- [x] 3.2 Validate the selected method in the checkout POST and dispatch to the existing sale handler. Test PayNow QR generation, confirmed Cash, selected-method retention on invalid input, invalid and duplicate method fields, existing POST routes, and repeated submissions.

## 4. Integration verification

- [x] 4.1 Run the POS build, lint and PostgreSQL-backed tests for authentication, shop selection, header layout and both payment methods.
