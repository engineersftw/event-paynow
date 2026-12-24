## Context

The POS is an Express app in a Cloudflare container behind a Worker (`deploy/worker.js`). The container gets its settings as environment values the Worker passes in `startContainer`, and it has internet access. Pages use a strict CSP (`default-src 'none'; img-src 'self'`), forms are urlencoded with an 8 KB limit, and every POST must carry the site's own `Origin`. Payment details are edited on the payment page (`POST /payments/:reference/details`), and "Reset sales" deletes every payment of a shop in one statement (`resetSales`). New tables and write routes must also be covered by the restricted runtime database login (`runtime-access.ts`, `test/rollout.test.ts`).

## Decisions

- **R2 through its S3 API, not a Worker binding.** The container cannot use Worker bindings, but it can call `https://<account>.r2.cloudflarestorage.com`. The POS signs requests with `aws4fetch` (small, no SDK) for `PUT`, `GET` and `DELETE` on one bucket. A bucket-scoped R2 token (object read and write only) limits what a leaked key can do. This also lets tests and local development use any S3-compatible server.
- **Private and proxied.** The bucket has no public address. `GET /payments/:reference/photo` looks up the payment through the same shop-scoped query the payment page uses, then streams the object with its stored type, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff` and a fixed `Content-Disposition: inline`. Not-a-member and no-photo both answer 404. The page shows it as `<img src="/payments/<ref>/photo">`, which `img-src 'self'` already allows.
- **Upload with a plain multipart form.** The form posts `multipart/form-data` to `POST /payments/:reference/photo`, parsed with `busboy` with a hard 10 MB limit and one file field, buffered in memory (10 MB fits the container). It works without scripting, like the rest of the POS. The `Origin` check already runs before parsing. Client-side resizing is out of scope; phone photos of 3 to 8 MB fit the limit.
- **Check the bytes.** The POS reads the first bytes (JPEG `FF D8 FF`, PNG signature, WebP `RIFF....WEBP`) and uses that type, ignoring the browser's file name and `Content-Type`. HEIC is rejected with a message to choose JPEG.
- **Storage and rows.** New table `payment_photos (shop_id, reference, object_key, content_type, size_bytes, created_by, created_at)`, primary key `(shop_id, reference)`, foreign key to `payments` with `ON DELETE CASCADE`. Object keys are `shops/<shop id>/<random uuid>`: never derived from user input, and unique per upload so a replacement never overwrites the file a reader may be fetching.
- **Write order.** Upload the object first, then upsert the row in a transaction that checks the payment is still pending or received, then delete the previous object. If the row write fails the new object is deleted. A crash between steps can leave an unreferenced object, which costs a few cents and is logged, not exposed.
- **Reset.** `resetSales` first reads the shop's object keys, then deletes the payments (the cascade removes the rows), then deletes the objects in batches. A failure to delete objects is logged with a count and does not undo the reset.
- **Off by default.** `POS_PHOTOS_BUCKET`, `POS_PHOTOS_ENDPOINT`, `POS_PHOTOS_ACCESS_KEY_ID` and `POS_PHOTOS_SECRET_ACCESS_KEY` enable the feature together. If any is missing the routes are not registered and the page shows no controls. The Worker passes them to the container like `DATABASE_URL`; the key pair is a Worker secret and the bucket and endpoint are plain variables.
- **Runtime database grants.** `payment_photos` gets SELECT, INSERT, UPDATE and DELETE for the runtime login, and `rollout.test.ts` covers the new routes under that login.
- **Wording and privacy.** The photo form says who can see it ("visible to everyone in this shop") and when it is deleted. Four languages.

## Risks / Trade-offs

- Photos pass through the container's memory and the Worker. At about 10 MB and a handful of shops this is fine; heavy use would need direct uploads with signed URLs.
- Keeping the bucket private costs one extra hop per view, in exchange for membership checks on every read.
- The R2 access key lives in the same place as the database password. A leak exposes only that bucket's photos.
- Images can contain personal data. Retention is "until the sale is reset or the photo removed"; there is no automatic expiry in this change.
- Real R2 behaviour (credentials, endpoint format) cannot be tested from CI. The first deployed upload is the real check.
