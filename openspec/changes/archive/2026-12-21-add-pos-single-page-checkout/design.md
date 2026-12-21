# Design

## Context

The POS renders HTML in Express and keeps sessions and payment records in PostgreSQL. `POST /payments/checkout` and `POST /payments/:reference/receive` currently redirect to `GET /payments/:reference`. The existing payment view handles QR rendering and receipt attribution. Checkout already has a nonce-protected script for the calculator and shared header preference.

## Goals / Non-Goals

- Make checkout, payment details and the next sale feel like one screen with a persistent header, immediate progress and an in-place result.
- Use the existing Express routes and progressively enhance them with a small TypeScript client. The first phase covers the counter flow. A framework migration, offline sales, persistent caching of private data and converting settings and reports are outside scope.

## Decisions

- Keep complete server-rendered pages for the initial request, direct links and fallback. Add an explicit same-origin request mode on the existing checkout and payment routes that returns a typed response with the view content, title, and canonical path. Add representation-aware caching headers and retain `no-store` for private responses.
- For enhanced sale creation and receipt confirmation, render the view directly from the committed payment and resolve any required actor details on the server. Reuse the existing validation, authorization, origin checks, submission UUID and revision guards, and QR rendering and fallback. Existing form submissions keep the redirect flow.
- Delegate narrowly to eligible links and forms. Update browser history only after a successful view change and revalidate Back and Forward with GETs. Restore focus on navigation and announce loading, validation and recovery in the chosen language. Reinitialize calculator behavior when mounting checkout, retain the header disclosure state and refresh route-dependent header affordances. Never execute scripts from a fetched response.
- Keep the current view while waiting and ignore superseded read responses. Serialize UI writes with an in-flight guard. Display a confirmed status only after a server result. Preserve an unconfirmed create's submission UUID and original fields for an explicit retry, and offer a fresh payment read when receipt confirmation is uncertain. Switch to a safe full-page GET if an unexpected response, session redirect or client and server version mismatch requires it. Never replay a write automatically.
- Keep auth, shop switching, preferences, reports, downloads, edits and void confirmation on ordinary navigation. Keep private view data out of browser storage and history state. Use the existing nonce policy and keep the server responsible for payment data and authorization.

## Risks / Trade-offs

- An in-place transition does not eliminate cold starts, database latency or QR work. Use a fixed browser and network profile to compare the native and enhanced flows. Record action-to-feedback, action-to-result, PayNow QR-ready times, request counts and transferred bytes. Check that each supported successful write avoids the redirect GET, and document the observed timing.
- A deployed client may outlive a release or shop change. Verify fallback against incompatible responses, expired sessions and stale shop selection. Never render a response for an old navigation after a newer view has loaded.

## Local benchmark

Measured in Chromium at 1024 × 600 with PostgreSQL fixtures and 120 ms simulated network latency, 1.6 Mbit/s download and 750 kbit/s upload. Each number is the median of three runs. The timer starts before the Playwright click. Response bytes include headers and bodies for payment routes during each action. The benchmark excludes initial page assets, cold starts and production network variance.

| Action and measure | Native forms | Enhanced checkout |
| --- | ---: | ---: |
| Create PayNow, visible saving feedback | No inline feedback | 38 ms |
| Create PayNow, result visible | 515 ms | 336 ms |
| Create PayNow, QR decoded | 532 ms | 351 ms |
| Create PayNow, requests and response bytes | 2 / 30,985 B | 1 / 26,816 B |
| Mark received, visible saving feedback | No inline feedback | 34 ms |
| Mark received, result visible | 351 ms | 211 ms |
| Mark received, requests and response bytes | 2 / 5,750 B | 1 / 1,429 B |

Reproduce with a configured `POS_TEST_DATABASE_URL` using `POS_COUNTER_BENCHMARK=1 pnpm --filter paynow-pos exec vitest run test/counter-view.test.ts -t 'measure native' --reporter=verbose --silent=false`.
