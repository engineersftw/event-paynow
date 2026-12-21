# Tasks

## 1. Server views and responses

- [x] 1.1 Add explicit enhanced responses for authorized checkout and payment reads, sale creation and receipt confirmation on the existing routes. Add request tests for complete-page fallback, canonical paths, committed result rendering without a redirect GET, validation, session and shop checks, revision conflicts, duplicate submission handling and private response headers.

## 2. Counter experience

- [x] 2.1 Add client navigation for Recent payments and New sale and in-place updates for the three supported writes. Add browser coverage for a stable document, direct links and refresh, Back and Forward, focus, localized progress, reinitialized calculator controls and the shared header preference.
- [x] 2.2 Handle malformed or superseded responses, validation errors and uncertain writes. Verify with delayed and interrupted browser requests that the UI keeps the correct draft, never retries automatically, and recovers without duplicate sales. Document the counter flow and fallback in the POS guide.

## 3. Verification

- [x] 3.1 Compare native and enhanced checkout on a tablet viewport with the same throttled network and database fixtures. Record feedback, result and QR-ready timings, request counts and transfer size. Verify that supported successful writes omit the follow-up page GET and that progress appears before the response resolves.
- [x] 3.2 Run the POS build, repository checks, PostgreSQL-backed POS tests and strict OpenSpec validation.
