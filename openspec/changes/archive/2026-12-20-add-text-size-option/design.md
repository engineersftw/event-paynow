# Design

## Context

The POS pages are server-rendered under a CSP with `default-src 'none'`, so no script can run. The language choice already works this way: a form posts to `/language`, the server sets the `pos_locale` cookie (one year, HttpOnly, SameSite Lax), then redirects to a safe return path. Nearly all sizes in the stylesheet are `rem` (including the `clamp()` headings), so changing the root font size scales the layout. Exceptions are the two header icons, set in pixels. See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:**
- Reuse the language cookie pattern; no script and no server storage.
- All text scales together without breaking the layout at 320 px.

**Non-Goals:**
- Other accessibility settings (contrast, dark mode, motion).
- Syncing the size across devices or storing it against an account.
- Scaling the QR image.

## Decisions

1. **Cookie `pos_text_size`, set by `POST /text-size`.** Values `large` or `larger`; anything else (or no cookie) is Standard. Same options and one-year life as the language cookie, same same-origin check and the existing `languageReturnPath()` for the redirect. Alternative: `localStorage` with a script. Rejected because the CSP forbids scripts and the first paint would flash the wrong size. A cookie also gives the right size on the first server-rendered page.
2. **Scale the root font size by percentage.** The server adds `data-text="large|larger"` to `<html>`; the stylesheet has `html[data-text=large]{font-size:125%}` and `html[data-text=larger]{font-size:150%}`. A percentage of the default keeps respecting the browser's own font-size setting. Alternative: a CSS `zoom` or `transform`. Rejected because it scales images and ignores the browser setting.
3. **Make the header icons scale.** Change the globe and swap icon sizes from pixels to `em` so they grow with text. The QR is sized in `rem` today (`min(100%,19rem)`), so it would grow; set it in `px` (304 px, the same size at Standard) so it keeps its size.
4. **Control next to the language dropdown.** A second `<details>` with an "A" icon and the current size label. The panel holds three buttons, like the language panel. Alternative: put it inside the language menu. Rejected because it mixes two different settings.
5. **Header layout at large sizes.** The topbar already wraps; at 150% the account links wrap onto more rows, which is acceptable. A Chromium test at 320 px and 150% checks that the page does not scroll sideways.

## Risks / Trade-offs

- [Wide tables overflow at large sizes] → the report table already scrolls inside its own region; the test checks the page body does not.
- [The QR scales with the text] → size it in px, and check its width at each size in the test.
- [Another cookie] → it holds no personal data and is not tied to a session.
- [Two header dropdowns crowd a phone] → they sit on the same row as the brand at 320 px at Standard; at larger sizes the row wraps.

## Migration Plan

No data change. Deploy as usual; rolling back ignores the cookie.
