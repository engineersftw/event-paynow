# Proposal

## Why

The QR library now gives callers the option to supply a logo and ships no PayNow artwork. PayNow POS and the Telegram bots should supply the PayNow mark themselves so their payment images remain recognizable while the npm package can be used with any branding.

## What Changes

- Show the PayNow mark in the POS checkout SVG and downloadable payment PNG.
- Include the same mark in Event, Simple, and Split bot QR photos, including paybacks, queued sends, early claims, and direct delivery.
- Include the mark in Telegram web payment and payback QR images, including images the web app forwards to Telegram.
- Keep the logo artwork in the apps. Keep the public library's default QR plain and its npm tarball free of PayNow artwork.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos` specifies the same app-supplied logo for inline and downloadable payment QRs.
- `payment-qr-issuance` specifies app-supplied artwork across the Telegram bots and web payment routes.
- `payback-qr` specifies matching branding in chat and web payback images.

## Impact

The change affects render calls, bundled app assets, app verification, and documentation. Payment payloads, existing status rules, text captions, and deployment targets stay the same.
