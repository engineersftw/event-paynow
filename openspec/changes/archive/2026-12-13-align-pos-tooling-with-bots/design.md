# Design

## Context

The POS uses `node:test` through `tsx`. Its current tests cover Google sign-in with a fake identity provider, PostgreSQL-backed checkout and receipt handling, and the mobile counter flow in Chromium. The POS migration runner applies `001_initial.sql` and records its filename in `pos_migrations` under the `paynow-pos-migrations` advisory lock. The standalone release ships a compiled `dist/migrate.js` and the migration files.

## Goals / Non-Goals

**Goals**

- Provide a fast POS unit-test entry point and preserve the existing database and browser coverage under Vitest.
- Support fresh and existing PostgreSQL databases through the same release migration command.
- Pin a small set of shared development dependencies in one place.

**Non-Goals**

- Rewriting repository queries, changing either application's production data model, deploying the POS from CI, and upgrading unrelated dependencies.

## Decisions

1. **Use a POS-local Vitest configuration with Node projects.** Keep the PostgreSQL and browser tests under an integration project with explicit `POS_TEST_DATABASE_URL` gating, isolated schemas, fake Google identity, and scoped cleanup. Add a database-free unit project with focused tests for the POS configuration parser. Keep the existing package test command as the entry point for both projects and allow each project to run on its own. Document the Vitest development Node requirement separately from the POS production runtime requirement. [Vitest test context](https://vitest.dev/guide/test-context)
2. **Use Drizzle Kit for generation and the PostgreSQL runtime migrator for application.** Use the Drizzle versions already resolved for the bots as the starting point. Add a POS PostgreSQL schema and generation command, and commit the generated baseline, snapshot, and journal. Verify that a fresh PostgreSQL schema reproduces the original tables, column defaults, foreign keys, uniqueness rules, CHECK constraints, and indexes. Keep the production entry point `node dist/migrate.js` and package the journal alongside the SQL. Drizzle Kit is a development dependency. The release includes Drizzle ORM and `pg`. [Drizzle migration generation](https://orm.drizzle.team/docs/drizzle-kit-generate)
3. **Import the existing baseline into Drizzle history once.** On a fresh schema, let Drizzle apply the baseline. On an existing schema, require the legacy `001_initial.sql` marker and verify the expected baseline before recording it in the Drizzle journal. Use the hash and timestamp read from the shipped baseline metadata. Scope the journal to the target PostgreSQL schema so independent test schemas cannot share migration state. Acquire the existing advisory lock key on a dedicated connection for both the handoff and the Drizzle run, and release it when finished or on failure. Keep the legacy history for provenance and reject ambiguous or drifted states before applying schema changes.
4. **Start with five exact catalog pins.** Put `typescript` 5.9.3, `@types/node` 22.20.5, `vitest` 5.1.0, `jsqr` 1.4.0, and `pngjs` 7.0.0 in the root default catalog. Use `catalog:` where the POS, bot, and QR library manifests declare them. Preserve the workspace QR dependency and the existing version overrides and install-script policy. [pnpm catalogs](https://pnpm.io/catalogs)

5. **Give the POS a dedicated GitHub Actions job.** Run it on pull requests and pushes to `main` in the existing CI workflow. Move the POS build into that job, preserving the existing bot check names and GitHub branch protection settings. Use the same Node 24 and pinned pnpm setup, cache, and frozen install as the other jobs. Start a disposable PostgreSQL 16 service with a readiness check and pass its runner-local connection string as `POS_TEST_DATABASE_URL` to the integration step. Install Chromium and its Linux dependencies with the workspace Playwright CLI. Run the POS unit and integration projects in separate steps. Fail the integration step if the database URL is unset, so a skipped database suite cannot pass CI. Use fake Google identity and job-local database credentials. [GitHub Actions PostgreSQL services](https://docs.github.com/en/actions/tutorials/use-containerized-services/create-postgresql-service-containers) · [Playwright CI browser setup](https://playwright.dev/docs/browsers)

## Risks / Trade-offs

- Replaying a baseline on an existing database can fail or damage migration history. Verify upgrade fixtures with existing rows, then exercise repeated and concurrent runs and reject a partial schema or incompatible history.
- A generated baseline can differ in subtle constraints or defaults. Compare fresh and legacy PostgreSQL schemas and run the existing repository and checkout tests against the new migrator.
- Workspace links can mask missing release files. Extract a production-only bundle outside the checkout and run the packaged migration, server, and checkout commands there.
- Missing CI prerequisites can silently skip coverage. Verify that the unit step runs without database credentials and that the integration step runs every expected PostgreSQL and Chromium test with the job-local database.

## Migration Plan

Ship the migration ledger handoff and the new baseline together. Run the existing release migration command before starting the new POS server. Supply a migration connection with database-level `CREATE` on the dedicated POS database and rights to create migration objects in the target schema. The pinned Drizzle migrator issues `CREATE SCHEMA IF NOT EXISTS` even for an existing schema. The server can use a separate connection with its existing privileges. During a rollback, redeploy the preceding application build and keep the Drizzle migration entry point for databases that have adopted the new history.
