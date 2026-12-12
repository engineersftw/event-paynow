# Tasks

## 1. Standalone app and persistence

- [x] 1.1 Scaffold the TypeScript POS app with its own build, configuration and deployment entry points. Document setup in the README and verify the app builds and boots independently.
- [x] 1.2 Add PostgreSQL migrations and persistence for accounts, sessions, store profiles and payments. Run migrations on a fresh Postgres instance and test the ownership, reference, idempotency and status constraints.

## 2. Sign-in and store setup

- [x] 2.1 Implement Google sign-in, persisted sessions and sign-out. Test returning users, invalid callbacks, expired sessions and cross-site writes.
- [x] 2.2 Implement store setup and editing with existing PayNow proxy validation. Test initial setup, invalid destinations, and denial of cross-store reads and writes.

## 3. Counter checkout

- [x] 3.1 Build the amount form and generation flow. Verify invalid amounts create no payment, retries return the same record, payee changes affect future sales, and decoding the rendered QR yields the fixed SGD amount, payee, reference and valid checksum.
- [x] 3.2 Add Mark as received below the QR, followed by the received state and New sale action. Test concurrent confirmation, persistence failures and preservation of the original receipt time and actor.
- [x] 3.3 Show recent payments and allow the shopkeeper to reopen them. Verify pending and received payments survive reload and sign-in, and that reopened pending payments display their original QR.

## 4. Verification

- [x] 4.1 Run an end-to-end test with a local PostgreSQL instance and a mocked identity provider. Exercise sign-in, setup, QR generation, reload, manual receipt recording and the next sale.
- [ ] 4.2 With a dedicated test store and Google client, verify the live sign-in callback and scan a generated QR in a supported banking app to confirm the destination and fixed amount before rollout.
