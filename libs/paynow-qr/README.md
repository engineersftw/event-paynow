# PayNow QR

This private workspace package owns SGQR PayNow payloads, proxy and amount helpers, reference generation, and QR rendering. Use `@event-paynow/paynow-qr` for portable code and `@event-paynow/paynow-qr/node` for the Buffer-based renderer used by the explainer.

Run `pnpm run qr:build` from the repository root to rebuild the ESM and declaration files. The app build and test commands build the package automatically. The portable renderer's existing `renderQrPng` function returns a BMP. Pass it to `bmpToPng` to get PNG bytes. `renderQrSvg(payload)` returns the same QR (same version, quiet zone and PayNow logo) as an SVG string built only from numbers and constants; both renderers share one layout (`qr-layout.ts`) so they cannot disagree.

## Regenerate image assets

Run these commands from the workspace root. The generators update the committed TypeScript assets in this package.

- Logo mask with the source PayNow logo PNG: `node libs/paynow-qr/scripts/generate-paynow-logo.mjs /path/to/logo.png`
- Font atlas with Python 3, Pillow and DejaVu Sans: `python3 libs/paynow-qr/scripts/generate-font.py /path/to/DejaVuSans.ttf 22`
