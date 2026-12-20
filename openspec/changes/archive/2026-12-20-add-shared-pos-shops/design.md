# Design

## Context

`stores.owner_id` is the PostgreSQL shop key. `payments.owner_id` scopes recent history and submission retries, and the received-state constraint currently equates the receiving account with the owner. Express resolves one account per session, Google sign-in uses issuer and subject, and checkout uses server-rendered forms and payment revisions. The production workflow migrates Supabase before publishing the new Container, while the current app can still receive traffic.

## Goals / Non-Goals

- Make shop identity independent of the accounts operating it and keep the acting account on receipt records.
- Use the existing Google session, localized server-rendered pages, and POS migration and test paths.
- Limit the membership model to one permission level per shop. Users share invitations through the channel they choose.

## Decisions

### Shop identity and membership

Use a stable shop UUID, a unique membership per shop and account, and a shop foreign key on payments. Create the shop and enroll its creator in one transaction. An owner-key alias during rollout is used only for compatibility with the previous release. Joining a shop uses the existing issuer and subject account key, avoiding account matching by display name or email.

Scope queries and constraints to the shop. Keep payment references globally unique and preserve submission idempotency within a shop. Store the acting member's account in `received_by` and keep existing revision guards for amount edits, voiding, and recording receipt. A database predicate or transaction ties each write to current membership and its requested shop.

### Session and checkout context

Save the active shop on the POS session. Separate devices with independent sessions can operate different counters. On a fresh session, use the sole shop, show the chooser if there are several, or show shop creation if there are none. Include the active shop name in the header and the originating shop ID in shop-scoped forms. Recheck membership and the session's active shop before a write. Use the session row to serialize shop switches against shop-scoped writes so a request either completes in its original shop or reports a stale context.

Keep the existing payment reference URLs. Resolve an old detail link through membership before returning payment data. If the payment is in another shop the user belongs to, offer an explicit switch and then reopen the detail. Apply the same shop authorization to inline and separate QR responses. Use localized errors and extend the existing local return-path checks for the chooser, payment links, and invite confirmation.

### Invitations

Generate an opaque random token using the app's existing token primitives. Store a digest with the shop, inviter, 24-hour expiry, and redemption state. Display the shareable link once at creation and explain that anyone holding it can sign in to accept. Sanitize the landing URL after capturing the token, preserve the pending invitation through the existing Google login flow, and keep token values out of logs, OAuth redirect parameters, and referrers. The confirmation page shows the shop name to the signed-in link holder. Rendering or previewing the invitation leaves its state unchanged.

Consume the invitation and insert membership together on a same-origin POST. Lock or conditionally update the invite row and enforce unique membership in the same transaction. If the account is already a member, leave the link usable by the intended recipient. Concurrent accepts by different accounts can grant access to only one. Use a generic unavailable response for invalid, expired, and used links.

## Risks / Trade-offs

- A copied invitation can be redeemed by its holder. The 24-hour expiry and one-time use bound that access path.
- One session can be shared by several tabs. The active shop label, form binding, and serialized write check protect against accidentally submitting a form from the previous shop.
- The first rollout spans two schema versions. Compatibility writes keep rows created by the previous app visible to the new app, and feature activation waits for the membership-aware release.

## Migration Plan

1. Apply a backward-compatible Drizzle migration that adds shop UUIDs, memberships, invite storage, and session selection. Backfill each existing shop, its original member, and its payments. Retain the old account-key columns and uniqueness for the previous app's reads and upserts. Fill shop IDs and creator membership for legacy inserts during the transition and verify constraints, indexes, fresh installs, and existing Drizzle and pre-Drizzle upgrade paths. Preserve all existing references and payment snapshots.
2. After applying the migration, the production workflow grants the configured Express runtime role the table and column privileges the POS uses. It connects with the runtime credentials and verifies the grants before publishing. Verify the old release against the expanded schema, then publish the new Container with shared-shop functionality gated during cutover. Verify sign-in and checkout with the limited runtime role.
3. After confirming the previous serving revision has drained, enable multiple shops and invitations. New receipts can then belong to any shop member, with the authenticated actor recorded. Treat the membership-aware release as the rollback floor once shared-shop data exists. Keep the expansion in place on rollback and defer legacy-column removal to a later release.
