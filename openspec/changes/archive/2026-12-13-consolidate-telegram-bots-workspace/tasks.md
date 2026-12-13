# Tasks

These tasks record the workspace move and local checks already completed on the branch.

## 1. Workspace and developer commands

- [x] 1.1 Create the bot workspace, move the Worker and package tooling, and update the root scripts and developer documentation. Verify workspace discovery, a clean frozen install, and the root build and Biome commands.
- [x] 1.2 Relocate the Node and Workers test configuration and suites. Verify both pools still discover the app tests and that the Node pool includes the QR library tests. Local result was 1,032 passes and one skip.
- [x] 1.3 Move the bot asset scripts and keep the explainer output under repository-level `out/explainer/`. Verify a full silent render through the root video command.

## 2. Cloudflare deployment

- [x] 2.1 Move the D1 migration files, Wrangler config, and Drizzle config. Verify migration files match the prior history byte for byte, all six apply to a disposable local database, and Drizzle's history check passes.
- [x] 2.2 Move the Pages project and align both deployment commands and CI working directories with the new layout. Verify a Worker dry run, a Pages Functions build, and an HTTP 200 from the Pages landing page through `pnpm run web:dev`.
- [x] 2.3 Update the deployment filters and deployment documentation. Verify Worker-only, Pages-only, shared source, D1, bot test, QR library, and POS-only changes select the expected jobs.

## Verification scope

Cloudflare builds, migrations, and previews were exercised locally. GitHub Actions and a live Cloudflare deployment were outside this verification.
