# Design

## Context

The POS has a workspace-aware Dockerfile, a compiled Drizzle migration command, and PostgreSQL integration tests. Its deployment guide contains a sample Durable Object that starts Express in a Container and forwards traffic to port 3000. `/healthz` confirms HTTP startup and performs no database query. The existing GitHub deployment workflow targets the Telegram Worker, Pages, and D1. The dedicated **POS PayNow** Supabase project was observed healthy with an empty `public` schema.

## Goals / Non-Goals

**Goals:** Keep build, migration, publication, and health verification tied to one commit, and make each release stage visible in GitHub Actions.

**Non-Goals:** Automatic database rollback, a staging deployment, Supabase Auth, and changes to the POS checkout flow are outside scope.

## Decisions

1. **Use a dedicated `Deploy POS` workflow.** Use `workflow_dispatch` with an explicit `main` job guard and a `pos-production` GitHub environment restricted to `main`. Give the job `contents: read` and serialize the entire release with a POS-specific concurrency group and `cancel-in-progress: false`. One job with named steps keeps the commit, build output, and release ordering together. Manual dispatch provides an explicit production release point. Automatic push deployment and reuse of the Telegram deploy workflow were considered. [GitHub deployment controls](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/control-deployments)
2. **Version the POS Worker and its Wrangler configuration.** Adapt the guide's Worker to accept only the configured deployment hostname and preserve the browser's request origin as it forwards to Express. Use the workspace's pinned Wrangler and the repository root as the Docker build context. Use `POS_ORIGIN` and `GOOGLE_CLIENT_ID` from environment variables to produce the effective Wrangler config from the checked-in source, setting the custom domain and app origin from the same validated HTTPS URL. Use the POS Worker and Container bindings with default preview URLs disabled. A dedicated Worker preserves ownership of the POS hostname and settings. Deploying through the Telegram Worker was considered. [Cloudflare Containers setup](https://developers.cloudflare.com/containers/get-started/) · [Workers Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
3. **Separate migration credentials from runtime credentials.** Use environment-scoped `POS_MIGRATION_DATABASE_URL`, `POS_RUNTIME_DATABASE_URL`, `GOOGLE_CLIENT_SECRET`, and the Cloudflare deployment credentials. Use the deployment token with the required Cloudflare account and zone permissions. Point both PostgreSQL URLs to the dedicated project's Supabase session pooler with `sslmode=verify-full`. The migration runner uses the public Supabase CA file from the checked-in POS deployment files, and the image includes that same CA at a stable path. Supply the migration URL only to the migration step. Pass the runtime URL as `DATABASE_URL` and the Google secret as `GOOGLE_CLIENT_SECRET` through Wrangler's secret upload mechanism using an ephemeral file outside the Docker context. Using the same login for both operations or storing credentials in image build arguments would widen access. [Supabase direct and pooled connections](https://supabase.com/docs/guides/database/connecting-to-postgres) · [Cloudflare Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
4. **Run the existing Drizzle migrator on every release.** After checking required configuration and building with the frozen pnpm lockfile, run `pnpm --filter paynow-pos migrate` with the migration URL mapped to `DATABASE_URL`. The migration journal and session advisory lock already handle retries and serialization. Use session pooling because the lock spans multiple SQL operations on one connection. Complete the migration before invoking Wrangler, even if only app files changed. A Supabase CLI migration flow would add a second journal for the same schema. [Supabase session pooling](https://supabase.com/docs/guides/database/connecting-to-postgres)
5. **Check public HTTP readiness after publication.** Request `GET /healthz` over HTTPS with bounded retries and per-request timeouts for cold starts. Use distinct deployment and readiness steps so a failure after publication is visible. Keep Google sign-in and a checkout against Supabase in the operator's post-deploy checklist, since HTTP liveness alone cannot verify either dependency.

## Risks / Trade-offs

- A database migration can succeed before Cloudflare fails to publish. Require schema changes to be compatible with the currently deployed app so it can continue serving, then fix and rerun the release. Keep the migration history intact during app rollback.
- GitHub-hosted runner egress and Cloudflare Container egress both need access to the session pooler. Document the connectivity prerequisite for projects that restrict database access. Keep the public CA current and verify hostnames on both connections.
- A new table can require runtime grants. Document how to keep the restricted runtime role's grants current and verify them during the first checkout after a schema change.

## Migration Plan

1. Set up the `pos-production` environment, Supabase roles and TLS configuration, Cloudflare hostname and credentials, and the Google OAuth callback for the same hostname.
2. After the implementing change reaches `main`, dispatch the workflow against the empty database to apply the baseline and publish. Confirm readiness and follow the checkout smoke test. Rerun to verify that no recorded migrations are reapplied.
3. If a release fails before publication, inspect the failed step and rerun after correction. If the deployed app needs rollback, redeploy the previous compatible app version while retaining the migrated database and its journal.
