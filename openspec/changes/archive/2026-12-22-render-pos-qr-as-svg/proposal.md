## Why

The payment page draws the PayNow QR as a base64 PNG inside the HTML. That costs about 21 KB of HTML that cannot be compressed, makes the server run the PNG encoder for every view, and forces the page policy to allow `data:` images. An inline SVG is a vector drawing: sharp at every size and text size, about 13.5 KB raw and about 2.8 KB when the server compresses it, and it needs no image policy exception.

This is a modest gain, not a fix for a reported fault. The QR already arrives inside the HTML, so there is no second request to remove.

## What Changes

- Add a portable `renderQrSvg(payload)` to `@event-paynow/paynow-qr`. It draws the same QR as the PNG renderer: same version, error correction level H, 2-module quiet zone, and the same PayNow logo in the centre.
- The payment page for a pending PayNow sale inlines that SVG with an accessible name instead of the base64 `<img>`.
- The page policy for counter pages drops `data:` from `img-src`.
- Keep `GET /payments/:reference/qr.png` unchanged for existing links and tests.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos`: the pending PayNow payment page draws the QR as inline SVG.

## Impact

- `libs/paynow-qr/src/qr-svg.ts` (new), shared QR and logo geometry with `qr-render.ts`, export in `index.ts`.
- `apps/pos/src/view.ts` and `app.ts`: inline SVG, narrower `img-src`.
- Tests that match `data:image/png;base64` (`checkout`, `locale`, `shops`, `counter-view`) change to match the SVG. New tests decode the SVG with a QR reader.
- `apps/pos/README.md`. No migration and no new dependency.
