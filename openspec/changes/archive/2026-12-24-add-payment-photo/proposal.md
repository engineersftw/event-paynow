## Why

A shopkeeper sometimes wants a picture with a sale: the item sold, a handwritten order, a delivery drop-off or a bank transfer screen. Today a payment holds only an amount, a description and tags, so the picture ends up in the phone's gallery with no link to the sale.

## What Changes

- A shop member can attach one optional photo to a payment from the payment page, replace it and remove it. The payment page shows it.
- Photos are stored in Cloudflare R2, in a private bucket. The POS reaches the bucket through R2's S3-compatible API, and shows the photo only to members of the payment's shop through a POS address. There is no public bucket address.
- JPEG, PNG and WebP up to 10 MB are accepted. The file type is checked from the file's own bytes, not the name the browser sends.
- Deleting a shop's sales (Reset) also deletes its photos.
- The feature is off until the R2 settings are present, so local development, tests and existing deployments keep working unchanged.
- English, Simplified Chinese, Malay and Tamil wording.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos`: a payment can carry an optional private photo.

## Impact

- `apps/pos`: a migration (new table `payment_photos`), runtime database grants, a small storage client, new routes on the payment page, a multipart upload parser dependency (`busboy`) and a tiny request-signing dependency (`aws4fetch`), views and four languages.
- Deploy: a private R2 bucket, an R2 access key limited to that bucket, four new settings passed through the Worker to the container (`apps/pos/deploy/worker.js`, `release.mjs`, the deploy workflow and secrets).
- Docs: `apps/pos/README.md` (setup, privacy, limits) and `env.example`.
- Tests use a local fake of the S3 API, so no Cloudflare account is needed to run them.
- Photos can show people and places. The payment page says photos are visible to every member of the shop and are deleted with the sale or on request.
