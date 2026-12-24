# Tasks

## 1. Storage and data

- [x] 1.1 Add migration `0010` for `payment_photos` (primary key `shop_id, reference`, foreign key to `payments` with cascade), the Drizzle schema entry and the runtime grants in `runtime-access.ts`.
- [x] 1.2 Add a small photo-storage module: read the four `POS_PHOTOS_*` settings (feature on only when all are set), sign `PUT`, `GET` and batch `DELETE` calls with `aws4fetch`, and expose put, get-stream and delete-many. Add `aws4fetch` and `busboy` to `apps/pos/package.json`.
- [x] 1.3 Add repository methods to read, set (guarded to pending or received payments, shop-scoped) and delete a payment's photo row, and make `resetSales` return the shop's object keys.

## 2. Routes and pages

- [x] 2.1 Add `POST /payments/:reference/photo` (multipart, one file, 10 MB limit, magic-byte type check, upload then row write then old-object delete, cleanup on failure), `POST /payments/:reference/photo/remove` and `GET /payments/:reference/photo` (shop-scoped, streamed with the stored type, `private, no-store`, `nosniff`, 404 otherwise). Register them only when the feature is configured. After `resetSales`, delete the returned objects and log failures.
- [x] 2.2 Show the photo and the add, replace and remove controls on the payment page (hidden when voided or when the feature is off), with the visibility note, in English, Simplified Chinese, Malay and Tamil. Keep the page usable at 320 px with Extra large text.

## 3. Deploy, tests and documentation

- [x] 3.1 Pass the four settings through `apps/pos/deploy/worker.js`, `release.mjs`, `wrangler.pos.json` and `.github/workflows/deploy-pos.yml` (secret key pair, plain bucket and endpoint), optional so existing releases still deploy. Document creating the bucket and a bucket-scoped R2 token in `apps/pos/README.md` and `env.example`.
- [x] 3.2 Test with a local fake S3 server: upload, view by a member, 404 for a non-member and signed-out, wrong type with a renamed extension, over-size, replace deletes the old object, remove, voided payment, Reset deletes objects, feature off shows no controls and registers no routes, the runtime-login rollout test, and the four languages. Add a Chromium test at 320 px with Extra large text that uploads a photo and sees it.
- [x] 3.3 Run the POS build, Biome and the PostgreSQL-backed suite, and the type-check for the whole workspace.
