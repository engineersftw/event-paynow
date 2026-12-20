# Design

## Context

The POS serves a Google sign-in card when the visitor has no session. For a signed-in visitor, the same `/` URL opens checkout or the relevant setup or shop selection flow. The shared page layout renders a placeholder brand mark, the language switch and a content-versioned stylesheet. The POS runs separately from the Telegram bots' site and already has a trusted public origin in `POS_ORIGIN`.

## Goals / Non-Goals

Use the existing Express renderer, localized message catalog and deployment pipeline. Keep the public experience usable without client-side JavaScript or access to shop data. Payment execution and bank credit verification remain part of the existing checkout workflow.

## Decisions

### Keep the home URL as the entry point

Render a dedicated landing view from the signed-out home branch after resolving the session. Render the existing sign-in responses for protected paths and retain the invite handling. A visitor with no session cookie can see the page without a database query. The Google button uses the existing OAuth start route. Keep the current language cookie, English fallback and signed-out return to `/`. A separate marketing URL would give visitors a second address to find and share.

Use a prominent heading and sign-in button, followed by the three steps of counter checkout. Explain on the page that the shopkeeper checks the bank credit and records receipt. Mention reporting and CSV export when shared shops are enabled. Keep the page usable at mobile widths with the existing header and palette.

### Package the approved logo and preview with the POS

Use the approved horizontal logo from the logo design turn. The source is `generated_images/01a222ab-2eab-7cc3-95f3-d3716a54c174/exec-e32232a3-a118-4af9-9615-7fe26fcdc9b5.png` under `CODEX_HOME`, a 2172 × 724 transparent PNG with SHA-256 `e84aa391c095cb2c75d7cff51c220156b4b847af481c854f2644ff293e5bc4f0`. At apply time, keep the design and optimize the header asset, derive a square favicon from the mark, and compose a 1200 × 630 opaque landscape JPEG with the approved logo on a light background. Keep the artwork independent of payment payloads. Reusing the narrow transparent lockup directly as the social card would leave the wordmark small or subject to feed cropping.

Store the browser-ready assets in the POS package and include them in its `files` allowlist for standalone and Docker releases. Resolve them from the package layout used by both source tests and the built server. Serve known asset paths before session middleware with the correct media types and public cache headers. Use versioned image URLs when setting immutable caching. Use an image with reserved dimensions and the accessible name PayNow POS inside the existing home link.

### Render crawler metadata with the landing view

Pass landing-page metadata to the document renderer. Render the canonical link, description and Open Graph tags in the HTML head, including `og:type=website`, `og:site_name`, `og:locale`, `og:image:type` and image dimensions and alt text. Include a large-image Twitter card using the same public JPEG. Construct the page and image URLs from `POS_ORIGIN` and use the existing HTML escaping for metadata values. Metadata strings come from the landing copy catalog and default to English for anonymous crawlers. Keep the existing no-store policy for session-aware and language-aware HTML. Browser-injected tags would leave crawlers that fetch HTML only without preview metadata.

## Risks / Trade-offs

- The same URL serves public and signed-in views. Keep HTML non-cacheable and test the anonymous and authenticated responses independently.
- A logo can load successfully in the workspace with a missing file in the container. Verify that the standalone package includes every asset and that the built server serves each public URL.
- Social services cache previews independently of the app. Use a versioned image URL and validate the raw production HTML and image after release.

## Migration Plan

Ship the page and packaged assets together through the existing POS deployment workflow. The change uses the existing database and deployment settings. An application rollback can restore the previous layout and signed-out page.
