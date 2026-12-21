# Tasks

## 1. Collapsible header on the payment page

- [x] 1.1 Make the header script and nonce usable without the calculator script, pass a nonce from the payment page route, and build a payment Content-Security-Policy that keeps `img-src data:` and adds the nonce. Test that the payment page for pending, received, voided, cash and inactive-shop payments carries the toggle and that other pages (reports, settings, shop list, Profile, void confirmation) do not.
- [x] 1.2 Test that the stored preference is shared: hiding the header at checkout opens a payment collapsed, showing it on the payment page makes checkout open expanded, and unavailable storage starts expanded.

## 2. Compact spacing

- [x] 2.1 Apply the compact main and card padding and the smaller margin to the payment page, and reserve room for the Show header control beside the store name and amount. Update any existing test that depends on the old spacing.
- [x] 2.2 Verify in Chromium that a pending payment at 390 by 700 with the header collapsed shows the amount and the whole QR without scrolling, that the expanded gap and card padding are within 16 CSS pixels and 1 rem, and that 320 px with Extra large text in English and Simplified Chinese has no sideways scrolling and keeps the actions reachable.

## 3. Documentation

- [x] 3.1 Update the POS README about the shared header preference and the payment page. Run the POS build, Biome and the PostgreSQL-backed suite.
