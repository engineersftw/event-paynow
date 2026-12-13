# Tasks

## 1. Package and QR implementation

- [x] 1.1 Add the private package under `libs/paynow-qr`, register `libs/*` and declare workspace dependencies in the root and POS. Verify package discovery and a clean frozen install with the updated lockfile.
- [x] 1.2 Move the SGQR payload builder, TLV and CRC16 code, amount helpers, proxy validation and reference generation. Remove the pure helpers' dependency on app types and verify the existing golden payload, reference extraction, mobile and UEN, amount and checksum tests.
- [x] 1.3 Move both renderers, PNG conversion, the logo and font assets and their generation scripts. Document asset regeneration paths. Build the portable and Node ESM exports and declarations, and verify the existing logo, text band, PNG and decoded-image tests through the package or its colocated implementation tests.

## 2. Consumers and releases

- [x] 2.1 Migrate the Worker bots, Pages Functions, explainer and their fixtures and mocks to package imports. Update the architecture, developer commands and testing docs. Verify the root and Pages type-checks, both Vitest pools and the explainer's QR generation through its normal entry point.
- [x] 2.2 Migrate the POS and its tests to the package, remove the renderer path override, and update its release instructions. Run the POS suite with disposable PostgreSQL, then extract a production-only release outside the checkout and verify migrations, startup and successful checkout with a decodable QR.
- [x] 2.3 Consolidate QR renderer dependencies in the library, retaining app-local dependencies that have independent uses. Verify a fresh frozen install and search for obsolete imports from `src/sgqr/`, `src/db/proxy-validation.ts` and application-relative imports from the POS into the root `src/` tree.

## 3. CI and Cloudflare integration

- [x] 3.1 Build the package from a clean install in the existing CI and Cloudflare jobs that use it. Update the deploy path filters and release docs. Verify a library-only diff selects Worker and Pages and preserves D1, POS-only and existing app-specific deploy behavior.
- [x] 3.2 From a clean install, verify the CI build, lint and test commands and build the Worker and Pages Functions locally. Check both bundles for accidental inclusion of the Node-only renderer.
