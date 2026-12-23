# Tasks

## 1. POS images

- [x] 1.1 Add the app-owned PayNow mark and pass its mask to both pending payment renderers. Verify the inline SVG and downloadable PNG have the same mark, decode to the same stored payload, and keep the current access checks and accessible amount.
- [x] 1.2 Extend POS browser coverage to verify the branded QR at 320 px with Extra large text and verify that cash, voided and received payments still show no QR. Document where POS maintains the logo.

## 2. Telegram images

- [x] 2.1 Add the app-owned mask and shared branded renderer under the Telegram payments source directory. Route Event, Simple and Split bot photos through it and verify branded, decodable PNGs for payments, paybacks, queued Split sends and early claims.
- [x] 2.2 Use the same helper for the web payment and payback image routes and images forwarded to Telegram. Verify the mark, unchanged payload and detail text, and the Pages build boundary. Document the app asset and the routes that use it.

## 3. Release verification

- [x] 3.1 Verify the two app masks match and run the POS, Telegram and QR library test suites. Inspect an npm pack dry run and confirm it includes the plain default renderer and excludes the app-owned PayNow assets.
