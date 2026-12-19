# Tasks

## 1. Workspace and lockfile

- [x] 1.1 Declare the root and POS workspace membership and pin pnpm. Verify workspace discovery shows both existing packages and document the developer install and package-specific commands.
- [x] 1.2 Convert dependency overrides and the install-script policy, then generate the shared lockfile using the existing locks as inputs. Review runtime and native dependency resolution changes. Remove both npm locks and verify a clean frozen install plus a second frozen install with no lockfile changes.
- [x] 1.3 Fix dependency resolution issues exposed by the workspace. Verify root and POS type-checks, lint, both Vitest pools, the POS suite against disposable PostgreSQL with Chromium, and the explainer entry point where the local video prerequisites are available. Convert current README, AGENTS, testing, architecture, review, and explainer command examples to pnpm.

## 2. CI and Cloudflare deployment

- [x] 2.1 Convert the existing CI jobs to use the pinned pnpm release, pnpm cache and frozen workspace install. Keep their check names and add the POS build to the existing build job. Verify CI passes on a pull request.
- [x] 2.2 Convert the D1 migration, Worker, and Pages jobs to use locked Wrangler commands and update the deploy filters for the workspace lockfile and settings. Verify the change detector with lockfile-only, Worker-only, Pages-only, POS-only and D1 migration changes. Exercise local migration and build the Worker and Pages artifacts without publishing.

## 3. POS release artifact

- [x] 3.1 Generate a production-only POS bundle containing the compiled server and migration files. Update `pos/README.md` with the exact build, packaging, migration and start commands. From an extracted bundle outside the checkout, run migrations against disposable PostgreSQL, start the server, and verify `/healthz` and the sign-in page.
