# Tasks

## 1. Payment page layout

- [x] 1.1 Reorder `paymentPage` as designed: amount, description, error, QR block, Mark as received, a details group with status, payment method and reference, who-acted, then Edit amount and Void. Apply the same order for payments without a QR. Update the styles for the group and any existing tests that match the old order.
- [x] 1.2 Add tests for the order in the pending PayNow, no-description, cash, received, voided and inactive-shop cases.

## 2. Verification

- [x] 2.1 Verify in Chromium at 320 px with Extra large text in English and Simplified Chinese that the amount is visible without scrolling, nothing scrolls sideways, and the actions remain reachable. Run the POS build, Biome and the PostgreSQL-backed suite.
