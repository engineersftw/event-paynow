# Tasks

## 1. Shared dependency pins

- [x] 1.1 Add the default catalog pins from the design, adopt `catalog:` in the three package manifests, and refresh the lockfile with the pinned pnpm version. Document where to update the pins. Verify a clean frozen install and inspect the lockfile for unrelated version changes.

## 2. POS tests

- [x] 2.1 Add POS-local Vitest unit and integration projects, convert all seven existing tests and their cleanup helpers, and add unit coverage for configuration defaults and invalid inputs. Verify unit tests run without PostgreSQL, integration skips explicitly when the database URL is absent, and all integration tests execute with disposable PostgreSQL and Chromium.
- [x] 2.2 Add a dedicated POS job to GitHub Actions CI and move the POS build into it. Run the unit project and the PostgreSQL and Chromium integration project in separate steps with a healthy PostgreSQL 16 service, test-only credentials, and Chromium installed by Playwright. Make missing integration prerequisites fail CI, document local test commands and the test-time Node requirements, and verify the workflow syntax and job commands. Keep the existing bot check names and confirm both bot pools still pass.

## 3. PostgreSQL migrations and release

- [x] 3.1 Define the POS PostgreSQL schema for Drizzle Kit and generate and commit the baseline, snapshot, and journal. Verify generation reports no further schema changes, and compare the original and generated schemas for defaults, keys, uniqueness, CHECK constraints, and indexes.
- [x] 3.2 Use the Drizzle PostgreSQL runtime migrator in the release command and implement the legacy baseline handoff under the existing advisory lock. Test fresh and pre-existing databases, seeded row preservation, repeated and concurrent runs, independent schema histories, and safe rejection of ambiguous legacy state.
- [x] 3.3 Include the Drizzle SQL and journal in the production artifact and update the POS deployment guide. From an extracted artifact outside the workspace, run the packaged migration command on disposable fresh and legacy PostgreSQL schemas, start the server with plain Node, and verify `/healthz` and a checkout QR. Run Biome, both app builds, and the full POS suite against the new migrator.
