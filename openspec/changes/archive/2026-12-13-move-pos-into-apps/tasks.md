# Tasks

## 1. Move the workspace

- [x] 1.1 Move the POS package, source, tests, migrations, and deployment guide to `apps/pos/`. Remove the explicit `pos` entry from `pnpm-workspace.yaml` and refresh the shared lockfile. Verify a clean frozen install resolves one `paynow-pos` package at the new location and inspect the lockfile for unrelated resolution changes.
- [x] 1.2 Update the repository project tree, POS deployment guide, and any active path-based references. Verify the deployment guide link points to `apps/pos/README.md`, the documented commands still filter by package name, and a POS-only path selects no bot deploy or D1 migration jobs.

## 2. Verify the relocated app and release

- [x] 2.1 Run the POS build and the existing integration suite from the workspace root against disposable PostgreSQL with Chromium. Verify the Node build, checkout, QR decoding, and manual receipt confirmation.
- [x] 2.2 Produce the standalone release with `pnpm --filter paynow-pos pm deploy --prod`. Extract it outside the checkout, verify its compiled QR dependency and original migration files, then run the migration and server commands with plain Node. Check `/healthz` and generate a checkout QR against disposable PostgreSQL.
