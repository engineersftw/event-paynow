# Deploy the PayNow POS

The POS runs as a standalone Node.js 22+ web app. It needs a dedicated PostgreSQL database, a Google OAuth web client, and a public HTTPS URL.

## 1. Prepare the database and domain

- Create a PostgreSQL database for the POS and make it reachable from the Node host. Use the provider's TLS connection settings. The database role used for migrations needs permission to create tables and indexes in the target schema.
- Pick the public hostname, such as `pos.example.com`, and connect it to the Node host. For a private host behind Cloudflare Tunnel, map the public hostname to the local HTTP service, such as `http://localhost:3000`. If Cloudflare proxies a public HTTPS origin, use Full (strict) with a valid origin certificate. Preserve the app's `Cache-Control: no-store` header for sign-in pages, checkout pages, and payment QR images. [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/get-started/) · [Full (strict)](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/) · [Cloudflare cache behavior](https://developers.cloudflare.com/cache/concepts/cache-responses/)

## 2. Configure Google sign-in

In Google Cloud, configure the OAuth consent screen and create a **Web application** client for this deployment. Add the exact authorized redirect URI, for example `https://pos.example.com/auth/callback`. Use the resulting client ID and secret in the app environment. [Google OAuth setup](https://developers.google.com/identity/openid-connect/openid-connect#setup)

## 3. Set the environment

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Connection string for the dedicated POS PostgreSQL database. |
| `POS_ORIGIN` | The public HTTPS origin, such as `https://pos.example.com`, with no path or trailing slash. The app checks this origin on form submissions. |
| `GOOGLE_CLIENT_ID` | ID of the Google OAuth web client. |
| `GOOGLE_CLIENT_SECRET` | Secret of the Google OAuth web client. |
| `PORT` | HTTP listener port. Defaults to `3000`. Set it if your host assigns a port. |

Keep the database connection string and OAuth client secret in the host's secret configuration.

## 4. Build, migrate, and start

Build from the workspace root. If your hosting configuration builds from a checkout path, use `apps/pos/` for the POS source. The POS build compiles the shared `@event-paynow/paynow-qr` package first.

```sh
pnpm install --frozen-lockfile
pnpm --filter paynow-pos build
pnpm --filter paynow-pos pm deploy --prod /path/to/paynow-pos-release
```

Use the pnpm version pinned in the root package manifest. The deploy command creates a standalone directory with `dist/`, `migrations/`, the POS manifest and production dependencies, including the compiled PayNow QR package. Copy that entire directory to the Node host. From inside it, with the environment set, run:

```sh
node dist/migrate.js
node dist/server.js
```

Configure your host to run the migration command as a release step before starting the new version. Use `GET /healthz` as the HTTP health check. It checks that the server responds. The checkout smoke test below verifies database access and Google sign-in.

## 5. Verify before using the POS at the counter

1. Open the public HTTPS URL and sign in with the Google account for a test store.
2. Save the test store's PayNow destination and generate a QR for a small SGD amount.
3. Scan it with a supported banking app and confirm the displayed recipient and amount. If you complete a test transfer, verify the credit in the receiving account before selecting **Mark as received**.
4. Reload the POS and confirm the payment appears in recent payments with the expected status.

For automated verification, set `POS_TEST_DATABASE_URL` to a disposable PostgreSQL database whose role can create schemas. From the repository root, run `pnpm --filter paynow-pos exec playwright install chromium` and then `pnpm --filter paynow-pos test`. The tests use isolated PostgreSQL schemas and mock Google sign-in.
