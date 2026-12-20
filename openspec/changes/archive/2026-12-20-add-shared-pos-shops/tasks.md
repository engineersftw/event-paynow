# Tasks

## 1. PostgreSQL migration and membership model

- [x] 1.1 Add shop UUIDs, membership and invitation tables, and session selection in Drizzle. Backfill shops, original members, and payments and support writes from the previous app during cutover. Extend migration tests to cover fresh, existing Drizzle, and pre-Drizzle databases, legacy writes after migration, and preserved references, payloads, statuses, and receipt actors.
- [x] 1.2 Add repository operations for atomic shop creation and membership-scoped lookup. Verify with PostgreSQL that one account can create two shops and only members can load each shop.
- [x] 1.3 Prepare the cutover gate and document the Supabase runtime grants, activation sequence, and rollback floor in the POS README. Verify pre-activation behavior with the previous app and verify sign-in and checkout using a disposable runtime role with the documented grants.

## 2. Active shop and payments

- [x] 2.1 Add localized shop creation, session selection, the active shop label, and the switcher. Cover zero, one, and multiple memberships, refresh, independent sessions, and shop creation with the HTTP and Chromium helpers. Document the counter workflow in the POS README.
- [x] 2.2 Scope settings, checkout, payment history, detail, QR, and payment writes to the authorized shop. Bind forms to the originating shop and guard writes against a concurrent switch. Verify isolation and stale form handling for two shops and a non-member, including both direct and inline QR access and authorized access via existing payment URLs.
- [x] 2.3 Preserve shop-scoped submission retries, payment revision checks, and the receipt actor for shared payments. Exercise cross-member edits, voids, receipt confirmation, and conflicting or duplicate actions in PostgreSQL tests, and decode a generated QR after switching shops to verify the destination and reference.

## 3. Invitations

- [x] 3.1 Implement 24-hour one-time link creation and transactional redemption with digest storage. Verify member-only creation, expiry, replay, an existing member leaving the link available, and concurrent redemption by two accounts in PostgreSQL.
- [x] 3.2 Add localized invite pages and preserve the pending invitation through Google sign-in without exposing the token after landing. Verify signed-out and signed-in acceptance, GET leaving the link usable, same-origin enforcement, sanitized return paths, and the new member's ability to invite others. Document how shopkeepers share and accept links in the POS README.

## 4. Integrated verification

- [x] 4.1 Run `pnpm run check`, the POS build, and the POS unit and PostgreSQL/Chromium integration suites used by the GitHub Actions POS job. Verify the bilingual counter flow from new shop creation through a colleague joining and confirming a payment, including that the colleague's other shops remain isolated.
