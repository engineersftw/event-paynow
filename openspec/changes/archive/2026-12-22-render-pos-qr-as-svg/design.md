## Context

`sendPaymentPage` renders a PNG with `renderQrPng` and `bmpToPng`, then embeds it as `data:image/png;base64,...`. `renderQrPng` builds the module matrix with `qrcode-generator` (level H), adds a 2-module quiet zone and clears a box for the PayNow logo, which is sampled from a 1-bit mask (`isLogoOpaque`) in the brand colour `LOGO_COLOR`.

## Decisions

- **One layout, two renderers.** Move the matrix, quiet zone and logo geometry (box size, white clear area, mask sampling) into a small shared function and have both the BMP and SVG renderers use it, so the two can never disagree about which modules are dark or where the logo sits.
- **SVG shape.** A single `<svg viewBox>` in module units with `shape-rendering="crispEdges"`: one white background `<rect>`, one `<path>` of horizontal runs for dark modules (skipping modules under the logo clear box), and one `<path>` of horizontal runs for the logo in `LOGO_COLOR`. No scripts, no external references, no `style` attribute, so the existing `style-src 'self'` policy holds.
- **Accessibility.** `role="img"` and `aria-label` with the existing localized `scanQr(amount)` text, replacing the `<img alt>`.
- **Policy.** Counter pages use `img-src 'self'` again. The recipient logo and other images are served from `self`; the implementation task confirms nothing else needs `data:`.
- **Keep `/qr.png`.** Existing tests, bookmarks and any caller keep working. It is no longer used by the page.
- **Fallback.** If rendering throws, the page shows no QR and keeps edit and void, as it does today.
- **Escaping.** The SVG is built only from numbers and constants, never from the payload text, so nothing user-controlled is placed in markup.

## Risks / Trade-offs

- Inline SVG is re-sent with each HTML load, while a cached PNG would not be. At about 3 KB compressed this is accepted.
- SVG at tiny sizes can antialias module edges differently from an integer-scaled PNG. `crispEdges` and a scan test in Chromium at 320 px and Extra large text guard against unreadable QRs.
- Two renderers must stay equal. A test compares dark modules from the SVG with the library's matrix.
