# Tasks

## 1. Library

- [x] 1.1 Extract the shared QR layout (matrix, quiet zone, logo box and mask sampling) from `qr-render.ts`, keeping the BMP output byte-identical, and add `renderQrSvg(payload)` that returns an SVG string built only from numbers and constants. Export it from `index.ts`.
- [x] 1.2 Library tests: the SVG's dark modules equal the matrix outside the logo clear box, the logo path matches the mask, the string contains no `<script>`, `style`, `href` or payload text, and a rasterised SVG decodes with `jsqr`.

## 2. POS

- [x] 2.1 Render the SVG in `sendPaymentPage` and inline it in `paymentPage` with `role="img"` and the localized `scanQr(amount)` label in place of the base64 `<img>`; keep the failure fallback. Remove `data:` from the counter `img-src` after confirming nothing else needs it, and keep `/payments/:reference/qr.png`.
- [x] 2.2 Update the tests that match `data:image/png;base64` (`checkout`, `locale`, `shops`, `counter-view`). Add a Chromium test that screenshots the page at 320 px with Extra large text, decodes the QR and checks there is no sideways scroll, and a test for the no-QR states and the render-failure fallback.

## 3. Documentation and verification

- [x] 3.1 Update the POS and library README text about QR rendering. Run the library and POS builds, Biome and the PostgreSQL-backed suite, and compare the HTML size before and after on a sample payment.
