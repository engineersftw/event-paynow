# Tasks

## 1. Brand assets

- [x] 1.1 Prepare the approved header logo, square favicon and 1200 × 630 social JPEG. Verify the wordmark, image dimensions and legibility at header, browser tab and preview sizes.
- [x] 1.2 Serve the versioned brand assets publicly, package them in the standalone POS release, and use the new logo and favicon in the shared layout. Check real asset responses before sign-in and verify the packaged files with the same deploy command the Docker build uses.

## 2. Public landing page

- [x] 2.1 Add the English and Simplified Chinese landing page for signed-out home requests. Explain the checkout and manual confirmation flow, include the shared-shop reporting copy when enabled, and keep Google sign-in prominent. Verify both locales, keyboard navigation and a 360 px browser viewport.
- [x] 2.2 Verify the same home URL opens checkout or shop selection or setup for signed-in shopkeepers. Cover Google sign-in, sign-out, protected pages and invitations using the existing POS HTTP tests. Document the public entry point and checkout behavior in the POS README.

## 3. Social preview

- [x] 3.1 Render landing-only Open Graph, canonical and large-image Twitter card metadata from the configured origin. Verify the original HTML without JavaScript, the configured origin under a different request Host, anonymous retrieval of the image with its declared dimensions and type, and the absence of private identifiers in payment and report page metadata.
- [x] 3.2 Document the public preview URLs and packaged assets in the POS README. Verify the documented URLs against a local standalone POS release.

## 4. Integration verification

- [x] 4.1 Run the POS build and test suites and verify the landing page, logo, preview image and existing signed-in flow together on the built app.
