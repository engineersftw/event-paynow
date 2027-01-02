# PayNow POS

> PayNow is a registered trademark of ABS. This is an independent open-source project, not affiliated with or endorsed by ABS or any bank.

<p align="center"><img src="./public/paynow-pos-logo.webp" alt="event-paynow bot logo"></p>


The POS runs as a standalone Node.js 22+ web app with PostgreSQL and Google sign-in.

Open the POS home page to see how counter checkout works, then choose **Continue with Google**. Returning shopkeepers go straight to checkout, shop selection or store setup, depending on their account.

Select the **Profile** icon in the header to see your Google display name or sign out. With an active shared shop, select its name to return to checkout. On a narrow landscape screen, scroll the header horizontally to reach the remaining links.

Select **English**, **简体中文**, **Bahasa Melayu** or **தமிழ்** in the header before or after signing in. English is the default. The POS remembers your choice in the same browser across visits and sign-in sessions.

Use the **A** button in the header, before or after signing in, to make all text **Large** (125%) or **Extra large** (150%). Standard follows your browser's own font-size setting and is the default. The POS remembers the size in the same browser, like the language, and does not store it on the server or against your account, so another browser or device starts at Standard. The payment QR keeps its size.

## Manage payments at the counter

Checkout shows **Saving…** while it waits for the server, then shows the PayNow QR, Cash receipt or recorded confirmation on the same page. Use **New sale** to go back to checkout. Recent payment links, refresh and browser history still work. Without JavaScript, checkout uses regular page loads.

If the POS cannot confirm a new sale, select **Retry this sale** to submit the same sale safely, or return to checkout and check Recent payments. If it cannot confirm a PayNow receipt update, reopen the payment to check the saved status before acting again.

- On wider screens, the sale form fills the checkout width with amount and description on the left and payment controls on the right. The fields stack on narrow screens. Recent payments appears below the sale form at every width.
- On signed-in checkout, select the chevron to **Hide header** and give the sale form more room. When the header is hidden, select the floating chevron at the top right to restore navigation. The same browser remembers the setting on reload and when you start another sale. The payment page (the one with the QR) has the same Hide header control and shares that setting, so a header hidden at checkout stays hidden there, and it uses tight spacing so the amount and the whole QR fit a phone screen. Reports, settings, the shop list, Profile and the void confirmation keep their regular header.
- Set up the shop's PayNow destination and the **Name shown to payers** (the name your bank has on record for the number or UEN; payers compare it with their banking app, which may hide some letters of an individual's name with X) before using checkout, including Cash sales. The name appears under the QR on the payment page with a note asking the payer to check they are paying the correct recipient. It is saved on each payment when the QR is created, so editing it later does not change QRs already issued. Shops created before this field existed keep selling without it; checkout shows a notice until the name is saved, and the migration `0007` adds the nullable columns without a backfill. It is typed by the shopkeeper and is not checked against the bank's registered name.
- To total items, select the calculator icon beside **Amount**. Enter prices or quantities and select **Apply amount** to fill Amount and close the calculator. **Cancel** or Escape keeps your original amount. Use the usual PayNow or Cash button when you are ready to save the sale.
- For PayNow, leave **PayNow** selected and choose **Generate PayNow QR**. Verify the credit in your banking app before selecting **Mark as received**.
- For physical cash, select **Cash** and choose **Record cash received** after taking the money. The POS saves the sale as received immediately and displays a Cash confirmation.
- Add an optional description of up to 120 characters to either type of sale. Shopkeepers can see it in Recent payments, payment details and Reports, including their CSV downloads.
- Use **Tags** to add up to 10 labels to either payment method. Focus the field to see shop tags, type to narrow suggestions, or use **Create** to add a new one. **Edit details** on a pending or confirmed payment lets you correct its description and tags.
- Open a pending payment and select **Edit amount** to correct it. Use the replacement QR and confirm the credited amount in your banking app before marking the payment as received.
- Open a pending payment and select **Void payment**, then **Confirm void**. It disappears from Recent payments and the POS retires its QR. You can still open the voided record from its original link. A copied QR cannot be revoked by the POS, and voiding cannot reverse a transfer.
- Received payments remain in Recent payments and are closed to amount edits and voiding.

Reports can filter by any selected tag. The billed and confirmed totals still cover the entire date range. The CSV matches the filtered rows and appends a `tags` column after `payment_method`. Tagged rows use a JSON array of names and untagged rows leave the cell empty. Existing columns keep their positions.

## Typeface

The interface uses Geist (latin, variable weight), served from `public/geist-latin.woff2` at a content-hashed address with a one-year immutable cache; the page policy allows fonts only from the POS itself. Text needing other scripts, such as Chinese or Tamil, falls back to a system font. Geist is licensed under the SIL Open Font License 1.1; the notice is in `public/geist-LICENSE.txt` and ships with the image. Text uses three weights (400, 500 and 600), spacing is on a 4 px grid, and corners are 8, 12, 16 or 24 px.

## Payment photos

A shop member can attach one optional photo to a pending or received payment, replace it or remove it from the payment page. JPEG, PNG and WebP files up to 10 MB are accepted; the type is decided from the file's bytes, and HEIC is refused. The photo is private: it is stored in a Cloudflare R2 bucket with no public address, and the POS serves it only to members of the payment's shop at `/payments/<reference>/photo` with `Cache-Control: private, no-store`. Everyone in the shop can see it. Voided payments keep their photo but it can no longer be changed, and **Reset sales** deletes the shop's photos.

The feature is off until all four settings exist **and** the shop has been switched on (see below), so existing deployments are unchanged:

| Setting | Kind | Value |
| --- | --- | --- |
| `POS_PHOTOS_ENDPOINT` | variable | `https://<account id>.r2.cloudflarestorage.com` (an HTTPS origin; `http://127.0.0.1` is allowed locally) |
| `POS_PHOTOS_BUCKET` | variable | the bucket name |
| `POS_PHOTOS_ACCESS_KEY_ID` | secret | an R2 API token's access key id |
| `POS_PHOTOS_SECRET_ACCESS_KEY` | secret | its secret access key |

To set it up, create a bucket with `wrangler r2 bucket create pos-payment-photos` and leave public access off. In the Cloudflare dashboard open R2, **Manage API tokens**, and create a token with **Object Read & Write** on that bucket only. Add the two variables and the two secrets to the `pos-production` GitHub environment and run **Deploy POS**. The Worker passes them to the container like the database URL. After changing any of these settings, deploy a new commit rather than re-running **Deploy POS** on the same one: the container is replaced only when the build id (the commit) changes, so a re-run of the same commit can leave a running container with its old environment until it has been idle for five minutes. Locally, any S3-compatible server such as MinIO works. If a photo cannot be stored the payment page shows an error and nothing else changes; if deleting a file fails after a reset, the POS logs a count and the unreachable files can be removed from the bucket.

### Switch photos on for a shop

Features are switched on per shop in the table `shop_features` (`shop_id`, `feature`, `enabled`). A feature is on for a shop only when a row exists for that shop and that feature name with `enabled = true`; no row or `false` means off. Photos use the feature name `photo_upload`. There is no screen for this table: change it in the Supabase SQL editor, as the database owner. The POS only reads it, on every request, so a change shows on the next page load with no deploy.

```sql
-- Find the shop id.
SELECT id, display_name FROM stores ORDER BY display_name;

-- Switch photos on for one shop (also turns it back on).
INSERT INTO shop_features (shop_id, feature, enabled)
VALUES ('<shop id>', 'photo_upload', true)
ON CONFLICT (shop_id, feature) DO UPDATE SET enabled = true;

-- Switch photos off. Existing photos are kept and come back when it is switched on again.
UPDATE shop_features SET enabled = false WHERE shop_id = '<shop id>' AND feature = 'photo_upload';

-- See what is switched on.
SELECT s.display_name, f.feature, f.enabled FROM shop_features f JOIN stores s ON s.id = f.shop_id;
```

A misspelt feature name or shop id leaves the feature off without an error, so check the last query. **Reset sales** still deletes a shop's photos when the feature is off.

## Operating multiple shops

When shared shops are enabled, open the **Switch shop** icon in the header and select a shop to go straight to its checkout. The menu marks your active shop. Choose **All shops** at the bottom to open the full shop list or create another shop. Each shop has its own PayNow destination and recent payments. The selection lasts for the current sign-in session. A tab left open on the previous shop will ask you to reopen checkout before submitting a payment or settings change.

In **Store settings**, **Deactivate shop** retires a shop: it leaves the header menu and cannot take sales, but it stays on the full shop list marked **Inactive**, and you can still open it to see its payments, reports and settings. **Reactivate shop** (same place) brings it back. **Reset sales** opens a confirmation page and, once you type the shop's name, permanently deletes every payment of that shop. The shop, its settings and its shopkeepers are kept. Download the report CSV first if you need the data. Any shopkeeper of the shop can use these actions. The migration `0006` adds the `is_active` column (default true), so existing shops stay active. Each reset is recorded: Store settings shows when the last reset happened (Singapore time) and who confirmed it. Only the most recent reset is kept. The migration `0008` adds the nullable `last_reset_at` and `last_reset_by` columns.

To share the selected shop, open **Store settings**, choose **Create invite link** under **Invite a shopkeeper**, and the new link appears on its own page, shown only once. Tap **Copy link** (or select the text if the browser refuses) and send it privately. The first recipient to sign in with Google and accept within 24 hours joins the shop. The link is `/invite/open?token=…`. The address answers with a normal page that carries Open Graph and Twitter tags (a generic invitation title, no shop name and no token) so chat apps show a preview, then sends browsers on to the invitation with a small script (no meta refresh, which crawlers follow and would lose the preview). Opening it (or a chat app previewing it) only stores the token in a cookie; only the recipient's explicit **Accept** uses the invitation. Links issued earlier with the token after `#` still open. Members can see the shop's payments, change payment and shop settings, and invite others. The recipient can switch between this shop and their other shops from the header.

The payment page for a pending PayNow sale draws its QR as an inline SVG (from `renderQrSvg`) with an accessible label, so the page needs no `data:` image policy and the QR stays sharp at every size and text size. `GET /payments/:reference/qr.png` still returns the PNG for members of the shop.

Every page ends with a small attribution footer, as on the Event PayNow web app: "Built by Michael Cheng, Claude Code AI & ChatGPT Codex." and "Open Source with ❤️.", with links to the author's LinkedIn page and this repository (both open in a new tab). The wording follows the POS language; names and links do not change. It sits outside the checkout content, so in-place navigation leaves it alone. Unmatched URLs return Express's plain 404 and have no footer.

**Store settings** has a **Tags** section for the shop's tags. It lists each tag with the number of sales using it. Any member of an active shop can add a tag ahead of time, rename one (every sale keeps the link and shows the new name; a name another tag already has is refused) or delete one (a confirmation page says how many sales lose the tag; the sales stay). An inactive shop shows its tags read-only. Tag names follow the checkout rules: trimmed, up to 40 characters, case-insensitive. No migration is needed.

**Store settings** also lists the shop's shopkeepers with their Google name, email and join date (a shopkeeper who has not signed in since the profile fields were added shows as "Shopkeeper"). Any member can remove another member, and any member can leave. The last member cannot be removed and cannot leave. A removed member loses access at once; payments they recorded stay in the history.

## Who created, confirmed and voided a sale

The payment page shows **Created by**, **Received by** and **Voided by** to the shop's members, using the person's Google name, else their email, else "Shopkeeper". The report table has the same three columns. Sales made before creators were recorded show no creator, and a line or cell stays empty when nobody is recorded. Who edited an amount is not recorded.

## Report on shop transactions

With shared shops enabled, select **Reports** for the active shop. The report opens on today's transactions in Singapore time. Set **From** and **To** to include the first and last billing dates, and use **Status** to show pending, confirmed or voided transactions. Choose a sortable column heading to change the order. The table starts with 100 rows per page and also offers 25, 50 and 250.

**Total billed** sums the current amounts of pending and received transactions. **Total confirmed** sums received transactions by their original billing date. Cash sales count toward both totals when recorded. A PayNow payment billed on Monday and confirmed on Tuesday adds to Monday's confirmed total. Status changes and amount edits can update historical totals. Both totals cover the selected dates regardless of the table status filter or page.

Select **Download CSV** to export all matching transactions in the current sort order. The CSV includes the reference, description, SGD amount, status and billed and confirmation timestamps in Singapore time, then `created_by`, `confirmed_by` and `voided_by`. Those three columns hold the Google name only ("Shopkeeper" when a person has no stored name), never the email, because the file can leave the app. The final column, `payment_method`, contains `paynow` or `cash`.

## Local environment

Copy `apps/pos/env.example` to `apps/pos/.env`. The server and migration command load this optional file from the POS directory. For an extracted release, put the file beside `dist/`. Values already exported to the process take precedence. Replace the Google placeholders to sign in locally.

## Run locally with Docker Compose

Use Docker Compose v2. From `apps/pos/`, copy the environment template if you haven't already, then start the stack:

```sh
cp -n env.example .env
docker compose up --build -d
```

Open [http://localhost:3000](http://localhost:3000) or check [the health endpoint](http://localhost:3000/healthz). Compose waits for PostgreSQL and runs the Drizzle migrations before starting Express. Register `http://localhost:3000/auth/callback` as an authorized redirect URI on your Google Web OAuth client. If you change the port or host, update `PORT`, `POS_ORIGIN`, and the Google callback to match how you open the app. [Google OAuth setup](https://developers.google.com/identity/protocols/oauth2/web-server)

Use `docker compose logs -f app` to follow startup and `docker compose down` to stop the stack while retaining its named database volume.

To run Express directly with Node, start just the development database from the workspace root:

```sh
docker compose -f apps/pos/compose.yml up -d db
pnpm install --frozen-lockfile
pnpm --filter paynow-pos build
pnpm --filter paynow-pos migrate
pnpm --filter paynow-pos start
```

Run the migration after the database shows as healthy in `docker compose -f apps/pos/compose.yml ps`. The example `DATABASE_URL` connects Node to the database on host port 5434. In Compose the app uses the database service's internal address.

## Run PostgreSQL tests locally

From the workspace root, start just the disposable test database:

```sh
docker compose -f apps/pos/compose.yml --profile test up -d test-db
pnpm install --frozen-lockfile
pnpm --filter paynow-pos exec playwright install chromium
```

Once the test database shows as healthy, run the integration project with the test URL from `env.example`:

```sh
POS_TEST_DATABASE_URL=postgresql://pos_test:pos_test@127.0.0.1:5435/paynow_pos_test \
  pnpm --filter paynow-pos test --project integration
```

Only the test database needs to run. Vitest starts its own app instances with fake Google sign-in. Stop the test service with `docker compose -f apps/pos/compose.yml --profile test rm -sf test-db`.

## Production deployment

Production needs a dedicated PostgreSQL database, a Google OAuth web client, and a public HTTPS URL.

For a managed deployment, follow [Cloudflare Containers with Supabase](#cloudflare-containers-with-supabase). For a standalone Node host, use the steps below.

## 1. Prepare the database and domain

- Create a PostgreSQL database for the POS and make it reachable from the Node host. Use the provider's TLS connection settings. The migration role needs `CREATE` on the dedicated database and permission to create objects in the target schema. Drizzle checks database-level `CREATE` even when that schema already exists. You can use a separate, less privileged role to run the server.
- Pick the public hostname, such as `pos-paynow.engineers.sg`, and connect it to the Node host. For a private host behind Cloudflare Tunnel, map the public hostname to the local HTTP service, such as `http://localhost:3000`. If Cloudflare proxies a public HTTPS origin, use Full (strict) with a valid origin certificate. Preserve the app's `Cache-Control: no-store` header for sign-in pages, checkout pages, and payment QR images. [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/get-started/) · [Full (strict)](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/) · [Cloudflare cache behavior](https://developers.cloudflare.com/cache/concepts/cache-responses/)

## 2. Configure Google sign-in

In Google Cloud, configure the OAuth consent screen and create a **Web application** client for this deployment. Add the exact authorized redirect URI, for example `https://pos-paynow.engineers.sg/auth/callback`. The POS requests the `openid`, `profile` and `email` scopes to show shopkeepers' names and emails to other members of the same shop. Use the resulting client ID and secret in the app environment. [Google OAuth setup](https://developers.google.com/identity/openid-connect/openid-connect#setup)

## 3. Set the environment

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Connection string for the dedicated POS PostgreSQL database. |
| `POS_ORIGIN` | The public HTTPS origin, such as `https://pos-paynow.engineers.sg`, with no path or trailing slash. The app checks this origin on form submissions. |
| `GOOGLE_CLIENT_ID` | ID of the Google OAuth web client. |
| `GOOGLE_CLIENT_SECRET` | Secret of the Google OAuth web client. |
| `PORT` | HTTP listener port. Defaults to `3000`. Set it if your host assigns a port. |

Keep the database connection string and OAuth client secret in the host's secret configuration.

## 4. Build, migrate, and start

Generate new SQL migrations from the workspace root with `pnpm --filter paynow-pos db:generate` after changing the PostgreSQL schema in `apps/pos/src/schema.ts`. Review the generated SQL and commit it with the Drizzle metadata under `apps/pos/migrations/`. Keep references to POS tables schema-relative so the migration also works in isolated test schemas.

Build from the workspace root. If your hosting configuration builds from a checkout path, use `apps/pos/` for the POS source. The POS build compiles the shared `@engineersftw/sg-payment-qr` package first.

```sh
pnpm install --frozen-lockfile
pnpm --filter paynow-pos build
pnpm --filter paynow-pos pm deploy --prod /path/to/paynow-pos-release
```

Use the pnpm version pinned in the root package manifest. The deploy command creates a standalone directory with `dist/`, `migrations/`, `public/`, the POS manifest and production dependencies, including the compiled PayNow QR package. Copy that entire directory to the Node host. The logo, favicon and social preview image ship in `public/`. From inside the release directory, with the environment set, run:

```sh
node dist/migrate.js
node dist/server.js
```

Configure your host to run the migration command as a release step before starting the new version. An existing database that applied `001_initial.sql` is checked against that baseline and recorded in Drizzle's history. Its original history and data are retained. To roll back the server, keep the current migration command for any database already adopted by Drizzle. Use `GET /healthz` as the HTTP health check. It checks that the server responds. The checkout smoke test below verifies database access and Google sign-in.

## 5. Verify before using the POS at the counter

Share the home URL configured by `POS_ORIGIN`. In a signed-out request to `/`, check that the canonical link and `og:url` point to that home URL and `og:image` points to a public JPEG on the same origin under `/assets/`. The image URL includes a version so it can change when the artwork changes.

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

## Cloudflare Containers with Supabase

The [Deploy POS workflow](../../.github/workflows/deploy-pos.yml) releases the POS from `main`. It builds the app, applies pending Drizzle migrations, publishes the Worker and Container, and checks `/healthz` on the public hostname. It then waits up to about eight minutes for `/healthz` to report the deployed commit in its `X-POS-Build` header and fails, naming the live build, if an older container is still serving. Read the live build yourself with `curl -sI "$POS_ORIGIN/healthz" | grep -i x-pos-build`. A running container keeps the environment it was started with, so the Worker compares the build the container reports with the build it was released with and, on a mismatch or a missing header, stops that container and starts a fresh one (once, before serving the request). The first request after such a release waits for the cold start, and a request in flight may fail once. The Worker never restarts a container when it has no release build (`dev`, for manual deploys). If the build check still fails after a release, look for `POS container reports build` in the Worker logs and inspect the container in Cloudflare **Workers & Pages → Containers**. Local runs report `dev`. The Worker forwards requests to Express, which handles Google sign-in and connects to PostgreSQL. Use a Workers Paid account with an active Cloudflare zone for the POS hostname. [Cloudflare Containers setup](https://developers.cloudflare.com/containers/get-started/) · [Workers Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)

### Prepare Supabase and Google

1. In the dedicated [POS PayNow project](https://supabase.com/dashboard/project/douhhywpordxaocdqvnz), open **Connect** and copy the **Session pooler** URL (port `5432`). Session mode retains the database session used by the migration advisory lock. Select a migration role that can create the application schema objects, then [create a separate login for Express](#create-the-express-database-login). Percent-encode special characters in both passwords. If you restrict database network access, allow the GitHub runner and Cloudflare Container to reach the pooler. [Supabase database connections](https://supabase.com/docs/guides/database/connecting-to-postgres)
2. Disable **Enable Data API** in the Supabase **Data API** integration because the POS uses server-side PostgreSQL. [Disable the Data API](https://supabase.com/docs/guides/api/securing-your-api#disable-the-data-api)
3. Use `pos-paynow.engineers.sg` as the POS hostname. In Google Cloud, create a **Web application** OAuth client and register the exact callback URL `https://pos-paynow.engineers.sg/auth/callback` for that hostname. [Google OAuth setup](https://developers.google.com/identity/openid-connect/openid-connect#setup)

The workflow adds `sslmode=verify-full` to both URLs. The runner uses the checked-in [Supabase public root CA](supabase-ca.crt), which the Dockerfile also copies to `/app/supabase-ca.crt`. When Supabase rotates the trust root, replace that file with the certificate downloaded from the project's **Database Settings → SSL Configuration**, verify it, and release a new image. [Supabase TLS setup](https://supabase.com/docs/guides/database/psql)

### Create the Express database login

1. **Create `pos_app` before the first deploy.** Connect with `psql` as `postgres` using the project's **Connect → Session pooler** details and the Supabase CA. Run these commands in `psql`. `\password` prompts for the new password and keeps it out of command history. [Supabase `psql` guide](https://supabase.com/docs/guides/database/psql) · [PostgreSQL password command](https://www.postgresql.org/docs/current/app-psql.html#APP-PSQL-META-COMMAND-PASSWORD)

   ```sql
   CREATE ROLE pos_app LOGIN;
   GRANT CONNECT ON DATABASE postgres TO pos_app;
   GRANT USAGE ON SCHEMA public TO pos_app;
   \password pos_app
   ```

2. **Set `POS_RUNTIME_DATABASE_URL`** as a secret in the GitHub `pos-production` environment. Replace `<POOLER_HOST>` with the hostname from **Connect → Session pooler** and `<ENCODED_PASSWORD>` with the percent-encoded `pos_app` password. Keep the migration credentials in `POS_MIGRATION_DATABASE_URL`. [Supabase database roles](https://supabase.com/docs/guides/database/postgres/roles)

   ```text
   postgresql://pos_app.douhhywpordxaocdqvnz:<ENCODED_PASSWORD>@<POOLER_HOST>:5432/postgres
   ```

3. **Use the same schema for both database logins.** The migration login needs permission to grant access to the POS tables it manages. After applying migrations, **Deploy POS** grants the table and column privileges used by Express, then connects as the runtime login to verify them. For shared shops this includes reading and inserting memberships and invitations, deleting memberships (removing or leaving a shop), deleting a shop's payments (Reset sales), renaming and deleting a shop's tags (Store settings), updating invitation redemption, locking membership rows, and updating the session's active shop. The rollout tests (`test/rollout.test.ts`) run the app as a restricted login with these exact grants, so a route that needs a privilege missing from `src/runtime-access.ts` fails the build instead of failing in production. When you add a write route or table, add it to those tests. The release stops before publishing if verification fails.

### Roll out shared shops

1. Leave the `POS_SHARED_SHOPS` variable unset or set to `false` in `pos-production`, and run **Deploy POS**. The migration preserves the single-shop checkout and backfills each existing shop and its original member.
2. Confirm that the workflow verified the runtime grants. Check Google sign-in, checkout, and an existing payment, then confirm the previous Worker and Container revision has drained.
3. Set `POS_SHARED_SHOPS=true` in `pos-production` and run **Deploy POS** again. Verify shop creation, switching, and invite acceptance with test accounts.
4. Before activation you can roll back to the previous release with the expanded schema in place. After activation, roll back only to a membership-aware image and keep `POS_SHARED_SHOPS=true` so all shop data remains accessible.

### Configure the GitHub environment

Create a `pos-production` GitHub environment and restrict deployments to the `main` branch. Add these environment variables and secrets. [GitHub environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)

| Name | Kind | Value |
| --- | --- | --- |
| `POS_ORIGIN` | Variable | `https://pos-paynow.engineers.sg` with no port, path, or trailing slash. |
| `POS_CONTAINER_PLACEMENT` | Variable | `current` by default. Set `apac-se` to route traffic to the Southeast Asia storefront. |
| `POS_SUPABASE_PROJECT_REF` | Variable | The project ref from the POS project dashboard URL. |
| `GOOGLE_CLIENT_ID` | Variable | Google OAuth web client ID. |
| `GOOGLE_CLIENT_SECRET` | Secret | Google OAuth web client secret. |
| `POS_MIGRATION_DATABASE_URL` | Secret | Supabase session pooler URL for the migration role. |
| `POS_RUNTIME_DATABASE_URL` | Secret | Supabase session pooler URL for the restricted Express login. |
| `CLOUDFLARE_ACCOUNT_ID` | Secret | Cloudflare account that owns the Worker and the Container deployment. |
| `CLOUDFLARE_API_TOKEN` | Secret | API token scoped to the account and zone, with the permissions to publish the Worker, push and deploy Containers, and attach the Custom Domain. |

Use the session pooler URLs from Supabase with the correct credentials and project suffix. The workflow selects the local and container CA paths automatically. Wrangler derives the route from `POS_ORIGIN` and passes only the runtime database URL and Google client secret to the Worker as secrets. The Cloudflare token needs permission to create the Worker on the first deploy and `Workers Routes Write` for the Custom Domain's zone. [Cloudflare Containers deployment](https://developers.cloudflare.com/containers/guides/deploy/) · [Workers permissions](https://developers.cloudflare.com/workers/authorization/workers/) · [Cloudflare Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

### Release and verify

Migration `0009` adds shop tags and payment links. Existing payments start untagged. The release grants the runtime login access to the tag tables after migration. CSV consumers can read the new rightmost `tags` column as a JSON array when the cell is populated.

1. After merging to `main`, select **Actions → Deploy POS → Run workflow**, with `main` selected. Releases are serialized. If migration or runtime grant verification fails, the workflow stops before publishing.
2. Check the workflow's public readiness step. On the first release, verify that the database has the POS tables and that `__drizzle_migrations` records the baseline and subsequent migrations, and confirm the workflow verified the [Express table grants](#create-the-express-database-login). Run the [checkout smoke test](#5-verify-before-using-the-pos-at-the-counter) to verify Google sign-in and Supabase reads and writes.
3. If publication or readiness fails, inspect the failed stage and the Cloudflare Worker and Container logs. Correct the cause and dispatch again. Drizzle skips recorded migrations. If an app rollback is needed, redeploy the previous compatible Worker version and retain the database and migration history. Keep schema changes compatible with the serving app so it can continue to run during migration and recovery.

### Configure storefront placement

1. Set `POS_CONTAINER_PLACEMENT=apac-se` in `pos-production` and run **Deploy POS**. The workflow verifies the serving storefront at public `/healthz`.
2. In Cloudflare **Workers & Pages → Containers**, open `paynow-pos-poscontainer` and verify the running `storefront-apac-se` instance's location. Cloudflare applies the Southeast Asia hint when it first creates the Durable Object and may place the container in another location. Run the [checkout smoke test](#5-verify-before-using-the-pos-at-the-counter) after the release.
3. To route traffic back to `storefront`, set the variable to `current` and redeploy.

POS pages use a versioned stylesheet that browsers can reuse across navigations. Signed-in pages and payment QRs still send `Cache-Control: no-store`.

## Payment QR artwork

POS keeps its center overlay in `src/paynow-qr-logo.ts`. The inline SVG and downloaded PNG use the same 128 × 79 mask from the original PayNow brand PNG. Keep it in sync with `apps/telegram-bots/src/payments/paynow-qr-logo.ts` when replacing the artwork.
