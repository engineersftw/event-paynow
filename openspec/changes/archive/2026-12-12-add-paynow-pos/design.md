# Design

## Context

The existing web app and bots use event-scoped data in D1. The POS can reuse the repository's runtime-independent PayNow payload encoder, payment reference generator, proxy validation, amount parsing and QR rendering. It needs its own identity, application and persistence boundaries.

## Goals / Non-Goals

- Make the counter flow work from a phone, tablet or desktop browser using a single amount field and a large, high-contrast QR.
- Preserve the exact amount, payee and reference issued for each sale. Keep the receipt status tied to the shopkeeper's action.
- Keep Google as the initial provider and one owner per store for the first release. Additional providers and shared cashier access can be proposed separately.

## Decisions

1. **Application boundary.** Put a standalone TypeScript web app under `pos/` with its own build and deploy entry points, server-side routes, and PostgreSQL migrations. Serve the checkout and its routes on the same origin. Reuse only the existing QR, reference, amount and proxy modules. Use a provider-neutral Node deployment and a dedicated PostgreSQL database rather than extending the event web app and D1 schema.
2. **Authentication and ownership.** Use a maintained Google OpenID Connect integration with server-side token verification and callback protections. Key identities by issuer and subject. Store opaque sessions in PostgreSQL and send the session token in a secure, HTTP-only cookie. Require same-origin or CSRF checks for writes. Resolve the store owner from the authenticated session and include ownership in every read and write. Request only identity scopes needed for sign-in. [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)
3. **Data model.** Store accounts, sessions, one store profile per owner and payment records. Payment records hold the store ID, positive integer SGD cents, unique reference, payee snapshot, issued payload, creation time, status, and receipt actor and time. Use database constraints for uniqueness, relationships and valid status combinations. Generate PNGs from the stored payload on demand.
4. **Issuance.** Validate amounts on the server using the existing positive decimal parser and its SGD 100,000 ceiling. Issue fixed-amount SGQR PayNow payloads with the stored profile, SGD currency, a stable reference and a valid checksum. The browser supplies an idempotency key scoped to the store that stays stable across retries of one sale. Reject reuse with a different amount. On success, display the persisted sale and allow recovery from recent payments if the browser missed the response.
5. **Receipt recording.** Use a single owner-scoped conditional update from pending to received. Return the stored result on a duplicate confirmation and retain its original time and actor. Replace the QR with the received state and a New sale action. Show a short instruction near the button to verify the deposit in the shopkeeper's banking app.

## Risks / Trade-offs

- A valid QR payload can still contain an unregistered or incorrect destination. Show the configured destination in store settings and have the shopkeeper confirm registration. Verify the payee and fixed amount in a supported banking app before the first live use.
- A pending QR may still be visible on a second screen or in a screenshot. Keep the status and reference visible to the cashier and describe receipt as a manual record.
- Duplicate submissions and interrupted responses can occur at the counter. Use database uniqueness and an atomic status update so retries can recover the same result.

## Migration Plan

Create the dedicated PostgreSQL database, configure a POS-specific Google OAuth client and run the initial migrations. Deploy the POS independently and verify sign-in, QR scanning and receipt recording against a test store. A rollback redeploys the prior POS version or takes checkout offline while retaining the PostgreSQL records.
