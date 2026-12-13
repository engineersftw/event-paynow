# Deploy the PayNow POS

The POS runs as a standalone Node.js 22+ web app. It needs a dedicated PostgreSQL database, a Google OAuth web client, and a public HTTPS URL.

## 1. Prepare the database and domain

- Create a PostgreSQL database for the POS and make it reachable from the Node host. Use the provider's TLS connection settings. The migration role needs `CREATE` on the dedicated database and permission to create objects in the target schema. Drizzle checks database-level `CREATE` even when that schema already exists. You can use a separate, less privileged role to run the server.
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

Generate new SQL migrations from the workspace root with `pnpm --filter paynow-pos db:generate` after changing the PostgreSQL schema in `apps/pos/src/schema.ts`. Review the generated SQL and commit it with the Drizzle metadata under `apps/pos/migrations/`. Keep references to POS tables schema-relative so the migration also works in isolated test schemas.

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

Configure your host to run the migration command as a release step before starting the new version. An existing database that applied `001_initial.sql` is checked against that baseline and recorded in Drizzle's history. Its original history and data are retained. To roll back the server, keep the current migration command for any database already adopted by Drizzle. Use `GET /healthz` as the HTTP health check. It checks that the server responds. The checkout smoke test below verifies database access and Google sign-in.

## 5. Verify before using the POS at the counter

1. Open the public HTTPS URL and sign in with the Google account for a test store.
2. Save the test store's PayNow destination and generate a QR for a small SGD amount.
3. Scan it with a supported banking app and confirm the displayed recipient and amount. If you complete a test transfer, verify the credit in the receiving account before selecting **Mark as received**.
4. Reload the POS and confirm the payment appears in recent payments with the expected status.

Use Node 24 for local tests to match CI. The server's production requirement is Node 22 or newer. Run the database-free unit tests from the workspace root:

```sh
pnpm --filter paynow-pos test --project unit
```

Set `POS_TEST_DATABASE_URL` to a disposable PostgreSQL database whose role can create schemas, then run the integration tests:

```sh
pnpm --filter paynow-pos exec playwright install chromium
pnpm --filter paynow-pos test --project integration
```

The integration suite uses isolated PostgreSQL schemas and fake Google sign-in. GitHub Actions runs both projects in its POS job with a disposable PostgreSQL 16 service and Chromium.
