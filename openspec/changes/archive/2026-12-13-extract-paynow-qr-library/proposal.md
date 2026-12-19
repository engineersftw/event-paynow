# Proposal

## Why

The bots, Cloudflare Pages, the POS and the explainer already share PayNow QR code, but they reach it through the root application's source tree. A dedicated workspace package gives those consumers an explicit dependency and lets the POS build without importing from the root application.

## What Changes

- Add a private `@event-paynow/paynow-qr` package at `libs/paynow-qr` and include `libs/*` in the existing root pnpm workspace.
- Move SGQR payload and checksum logic, image rendering and its assets, and the related amount, proxy and payment reference helpers into the package.
- Migrate the bots, Pages, POS, explainer and tests to the package. Give the Node-only renderer a separate entry point.
- Update CI, Cloudflare deployment filters and POS packaging to build and ship the library where it is used.

## Capabilities

### New Capabilities

### Modified Capabilities

## Impact

This is an internal refactor. The current QR payload fields, image output, payment flows and database schemas remain the acceptance baseline. The library is for workspace consumers. Registry publication and browser camera scanning are outside the scope.
