# Tasks

## 1. Remember and apply the size

- [x] 1.1 Add the `pos_text_size` cookie handling and `POST /text-size` in `app.ts` (same origin check, safe return path, one-year HttpOnly cookie), read the cookie on every request into `response.locals`, and set `data-text` on `<html>` in `page()` and the landing page; verify in a new integration test: default Standard, set Large and Extra large, an unsupported value and a cross-origin post change nothing, and the choice survives sign-out and sign-in.
- [x] 1.2 Add the `html[data-text=…]` rules to the stylesheet, convert the globe and swap icon sizes to `em`, and keep the QR image at its current size; verify by checking the generated stylesheet and the payment page QR width at each size in the Chromium test.

## 2. The control

- [x] 2.1 Add the "A" dropdown next to the language dropdown with Standard, Large and Extra large (English and Simplified Chinese labels, the current one marked, accessible name); verify in the integration test for markup and both languages.
- [x] 2.2 Add a Chromium test at 320 px for Standard and Extra large on sign-in, checkout, a payment page and the report: no page-level sideways scroll, the controls are reachable, and the QR width is unchanged.

## 3. Docs

- [x] 3.1 Update `apps/pos/README.md` to describe the text size option and that it is remembered per browser; run `pnpm run check`, `pnpm --filter paynow-pos build` and the POS unit and integration tests.
