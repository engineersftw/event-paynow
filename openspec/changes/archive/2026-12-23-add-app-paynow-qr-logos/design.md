# Design

## Context

The library renders an unbranded QR by default and accepts an optional `QrLogo` mask. Existing app call sites do not yet pass a mask. The main specs already describe branded payment images. This change makes the apps responsible for supplying the mark.

## Goals and scope

Use one logo design across POS checkout and downloads, Telegram payment and payback photos, and Telegram-backed web payment images. Keep the standard library import usable in Node.js, browsers and Workers, with no app asset in the npm tarball.

## Decisions

- Bundle matching single-color masks in the two app workspaces. Keep the source attribution with each app and verify both masks are generated from the same artwork. App-local assets work with the current POS Docker context and avoid a new runtime package or an external image request.
- Use one POS mask for inline SVG and PNG generation in `apps/pos/src/app.ts`. The SVG remains inline generated geometry, so its content security policy and accessible name work as they do today.
- Put the Telegram asset and branded image helper under `apps/telegram-bots/src/payments/`. This directory is available to both the Worker and Pages builds and already triggers both deploy paths. Call the helper through `qrPhoto` for Event, Simple and Split, and through the web handlers that directly render payment and payback PNGs. The Split queue continues to carry the existing payload and text lines.
- Validate decoded payloads in addition to checking for the mark and detail text. Verify the npm tarball separately so app branding cannot accidentally ship with the library.

## Risks and trade-offs

- Different app masks could drift. Keep their source and conversion settings documented and compare the masks in a test.
- A centered overlay obscures some modules. Use the library's bounded logo geometry and test short and long payment payloads, POS at narrow widths, and generated Telegram PNGs.
- A helper outside the Pages deploy filter could ship only to the bots. Keep the helper in the shared payments source directory and verify both builds.
