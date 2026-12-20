# Design

## Context

The shared POS page renderer places the language and text size controls in the top bar. It renders the active shop and Sign out in the navigation row. Session lookups currently return account and shop IDs, while Google sign-in already stores the account's name and email. The home route resolves the signed-in session's active shop before it renders checkout.

Checkout currently submits PayNow and Cash through two buttons and separate POST routes. Both routes reuse the same sale validation and persistence logic.

## Goals / Non-Goals

Reuse the authenticated session, shared page renderer, localized copy, and home route. The header identifies the current account and gives the shopkeeper a direct path to checkout.

## Decisions

### Resolve the account label with the session

Read the account's display name and email alongside the existing session lookup in both shop modes. Carry the profile fields in request-scoped view state after authentication. Use the name first, then email, then the localized Shopkeeper label. Escape the selected label through the shared HTML helper. A separate profile query would add a round trip to signed-in page loads.

### Put account controls in the top bar

Group the account label and existing localized Sign out control on the right, near the text size and language controls. Keep the sign-out form as a POST so navigation, prefetching, and crawlers cannot activate it. In portrait, allow the right-hand controls to wrap on narrow screens and let very long account labels break within their available width.

### Link the active shop name to checkout

Use the existing membership-checked active shop for the prominent navigation link to `/`. The home route resolves the active selection again on navigation, so the link uses the session's current shop if a different tab recently changed it. Keep Switch shop as a separate control. Use a larger relative font size for the shop name and allow it to wrap with the rest of shop navigation in portrait.

### Lay out the shared header in one row in landscape

Use the same header controls and anchors at every orientation. In landscape, place the logo, shop navigation, account and preference controls in a single non-wrapping row. Use a compact gap and let overflow scroll horizontally within the header content when necessary. Keep the preference dropdowns outside the clipping scroll region while aligned with the row, so they can open below it. Preserve the chosen text size, visible focus and logical keyboard order.

### Select the payment method before submitting

Use native PayNow and Cash radios in a labeled fieldset, styled as a segmented toggle. Keep the native focus and keyboard behavior. Use the radios' checked state in the existing stylesheet to show the matching localized text in a single submit button. The selection and label can update without JavaScript. Preserve the selected method and other form data when redisplaying a validation error or retry.

Submit the radio value to a dedicated checkout POST route, such as `/payments/checkout`. Accept the exact values `paynow` and `cash` and reject a missing, invalid or repeated value before issuing a sale. Reuse the existing checkout handler, submission ID, and active-shop checks. Keep the pre-existing POST routes for forms loaded before the release. The new route keeps method-aware forms distinct from older PayNow-only handlers during a rollback.

## Risks / Trade-offs

- Long account and shop names can compete with header controls. Verify the layout at 320 px with Extra large text in both supported languages.
- The fallback email is personal data. Render it only in the authenticated layout for that account and keep the current private page cache policy.
- Button text is presentation. The server uses the submitted radio value to select and validate the payment path.
