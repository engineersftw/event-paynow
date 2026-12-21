# Tasks

## 1. Checkout layout

- [x] 1.1 Scope the tighter top spacing to checkout and remove the extra workspace top margin. Measure the expanded gap in Chromium at 1024 × 600 with Standard text and assert at most 16 CSS pixels with aligned card tops.
- [x] 1.2 Add the native checkout disclosure and localized Hide header and Show header controls. Verify touch and keyboard operation in both languages with scripting disabled, the shop name stays visible, hidden controls leave tab order, and the amount field moves up. Document the controls in the POS README.
- [x] 1.3 Test toggling with an entered amount, description and Cash selection and on validation redisplay. Confirm the values, shop, errors and submission ID survive, no sale is submitted, and all navigation works after expansion.

## 2. Browser preference

- [x] 2.1 Remember and restore checkout visibility in browser storage. Scope the nonce to checkout rendering, including errors. Check the response policy, default expanded state, blocked storage, invalid preferences and isolation in a fresh browser context. Document browser-local persistence in the counter guide.
- [x] 2.2 Exercise reload, PayNow and Cash sale completion, return to checkout, and saving the expanded state again. Verify that public home, payment details, reports, settings, shop selection and Profile always show their full header without a toggle.

## 3. Integration

- [x] 3.1 Verify rotation, a one-row expanded landscape header, accessible dropdowns, and 320 px Extra large text in both states. Run the POS build, PostgreSQL-backed POS suite and Biome checks.
