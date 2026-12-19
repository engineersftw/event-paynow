# Design

## Context

Event, Split, and Simple PayNow run in a single Worker. The Pages Functions use the same D1 schema and import payment and access code from the bots. Keeping the Worker and Pages project under one application directory preserves these source relationships while allowing each to deploy with its own Wrangler configuration.

## Goals / Non-Goals

**Goals**

- Give the application ownership of its dependencies, development tools, tests, and Cloudflare configuration.
- Preserve the root pnpm entry points and independent Worker and Pages deployment decisions.

**Non-Goals**

- Separate Worker deployments for individual bots, product changes, and changes to database state.

## Decisions

1. Register `apps/*` in the existing pnpm workspace and keep a single lockfile. Put the bot dependencies and scripts in `apps/telegram-bots/package.json`. Root commands delegate to that package, so the root manifest can concentrate on repository tooling.
2. Keep the Pages Functions and public assets under the bot workspace's `web/` directory. Give Pages a private local manifest so Wrangler locates generated preview files under the Pages configuration. Without that manifest, the preview picked up the parent Worker's Durable Object bindings. The Pages job runs the existing root deployment wrapper from the repository root.
3. Move the D1 migration history together with the Worker config and Drizzle config. Keep the contents, filename order, database binding, and resource identifiers. Retain the migration job's ordering before Worker and Pages deployment. Both build jobs use the relocated workspace and their existing resource names.
4. Discover Node and Workers tests from the relocated app. Keep the QR library tests in the Node pool and the explainer's generated files in repository-level `out/explainer/`.

## Risks / Trade-offs

- Shell commands or CI can resolve a config from the wrong directory. Verify the root wrappers, local Pages HTTP preview, and both Cloudflare builds.
- Changed deployment paths can miss a shared dependency. Exercise change detection with Worker, Pages, migration, bot test, POS, and shared library changes.
- An applied D1 migration could look new if its filename changes. Compare the migrated files byte for byte with the original history and apply them to a fresh local database.

## Migration Plan

Land the directory move, workspace and lockfile changes, and CI path updates together. Use the same production Worker, Pages project, and D1 database. A rollback can revert the repository changes and redeploy the preceding artifacts because this move introduces no schema changes.
