# Proposal

## Why

The PayNow POS uses a separate test runner and hand-written migration tooling even though the Telegram bots already use Vitest and Drizzle. Aligning those tools and pinning shared dependency versions in one place simplifies development across the workspace.

## What Changes

- Use Vitest for POS unit tests and migrate the existing PostgreSQL and Chromium tests to the same runner.
- Use Drizzle Kit to generate PostgreSQL migrations and the Drizzle PostgreSQL migrator to apply them. Provide a safe handoff for databases that already applied the original POS migration.
- Add a default pnpm catalog for selected dependencies shared by POS, the bots, and the QR library. Start from versions already resolved in the lockfile.
- Add a dedicated POS job in GitHub Actions for the build, unit tests, and PostgreSQL and Chromium integration tests.
- Keep the standalone POS release and its existing migration and start commands.

## Capabilities

### New Capabilities

### Modified Capabilities

## Impact

The change affects POS development, CI, and deployment tooling. The POS keeps its dedicated PostgreSQL database, Google sign-in, checkout behavior, and existing `pg` repository queries. The bots' D1 migration workflow is outside this change.
