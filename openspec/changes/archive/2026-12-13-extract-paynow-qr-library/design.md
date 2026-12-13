# Design

## Context

`src/sgqr/` holds the PayNow payload builder, TLV and CRC16 primitives, integer-cent helpers, BMP and PNG rendering, font atlas and logo mask. Its Node renderer uses `qrcode` and returns a Buffer for the explainer and Node tests. The Worker, Pages and POS share the portable renderer, whose existing `renderQrPng` function produces BMP bytes before conversion to PNG. The POS also imports proxy validation and reference generation from `src/db/proxy-validation.ts` and has a TypeScript path override for the renderer dependency.

## Goals / Non-Goals

**Goals**

- Give each consumer a package dependency that resolves from a clean install, including a standalone POS release.
- Preserve the payload and rendering behavior exercised by the SGQR, Telegram, web and POS test suites.

**Non-Goals**

- Package publication, changes to QR or payment semantics, and changes to browser-side QR decoding.

## Decisions

1. **Use a single pnpm workspace with a new package.** Register `libs/*` in the root workspace and declare `@event-paynow/paynow-qr` as `workspace:*` in the root and POS manifests. The Pages Functions and explainer resolve it through the root package. A dedicated package with its own manifest and lockfile entry provides a boundary that a shared directory with relative imports cannot enforce.
2. **Build ESM JavaScript and declarations into `dist/`.** Export the portable API from the package root and the existing Buffer renderer from `@event-paynow/paynow-qr/node`. Use Node-compatible ESM imports and make the library own `qrcode-generator`, `qrcode` and its build-time types. The Worker and Pages use the portable entry and keep Node-only code out of their bundles. A source-only package would require consumers, including the plain-Node POS release, to handle TypeScript at runtime or bundle it separately.
3. **Move the QR implementation and its pure helpers together.** Relocate the `src/sgqr` modules, generated assets, and their generators. Make generator paths relative to the package and preserve existing generated contents and attribution. Relocate proxy normalization and reference generation with their existing algorithms, using a package-owned proxy type instead of importing a database type. Keep payment records, uniqueness checks, UI text and Telegram delivery in the apps. Keep TLV/CRC16 and renderer internals package-owned and run tests that need those internals beside the source.
4. **Build before consuming in each entry point.** Wire the library build into clean CI jobs and documented development, deployment and explainer commands. Worker and Pages jobs build it before Wrangler runs. Treat changes under `libs/paynow-qr/` as inputs to both deploys and keep the existing D1 and POS deploy boundaries. The POS keeps its external-package build and includes the library's compiled exports in its production dependency tree.

## Risks / Trade-offs

- A clean checkout can expose missing build steps → Run CI, Wrangler builds and the explainer entry point starting without a prebuilt library.
- A workspace link can hide missing files in the POS release → Inspect the production artifact for the library's compiled files and run it outside the checkout with plain Node.
- A runtime import or seemingly cosmetic renderer change can break QR generation → Run the isolate and image round-trip tests, check both Wrangler bundles for the Node-only renderer, and preserve the current bitmap, PNG, logo and text behavior.

## Migration Plan

Land the package, lockfile, import changes and build wiring together. Verify the Worker and Pages bundles locally without publishing, and verify checkout and QR generation from the standalone POS artifact against disposable PostgreSQL. There are no database migrations. A rollback can redeploy the preceding application artifacts and revert the workspace change as a unit.
