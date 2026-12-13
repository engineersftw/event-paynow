# Design

## Context

The root `event-paynow` package owns the Telegram bots, Worker, Cloudflare Pages dependencies, and shared tools. The `web/` directory compiles through the root package and has no manifest. The `paynow-pos` package has its own manifest and lockfile. It bundles shared source from `src/` and its deployment guide currently installs runtime dependencies with npm from the POS directory.

## Goals / Non-Goals

- Support one frozen install from the repository root and targeted commands for the POS.
- Preserve package ownership, the existing Cloudflare workflow job names and deploy boundaries, and a separately deployable POS artifact.
- Package extraction, source layout changes, product changes, and a new POS deployment workflow are outside the migration.

## Decisions

1. **Workspace layout.** Use `pnpm-workspace.yaml` with `pos` as the only child package. The root remains a workspace member. Keep existing names and use commands such as `pnpm run build` at the root and `pnpm --filter paynow-pos build` for the POS. This follows the two current manifests and avoids moving build entry points. [pnpm workspaces](https://pnpm.io/workspaces)
2. **Dependency conversion.** Pin one exact pnpm release in the root `packageManager` field and use it locally and in CI. Use both npm lockfiles as migration inputs. Prefer their locked resolutions where feasible and review differences, since importing is a fresh resolution. Commit a single root `pnpm-lock.yaml` and remove both npm lockfiles once a clean frozen install passes. [pnpm import](https://pnpm.io/cli/import)
3. **Install policy.** Translate the existing `minimatch` and `esbuild` overrides to workspace settings. Translate the existing version-scoped build-script policy to the selected pnpm release's supported settings. Confirm exactly which resolved `esbuild`, `workerd`, `better-sqlite3`, and other packages need scripts. Keep approval scoped to those packages and versions. Use pnpm's standard isolated installation layout and fix any undeclared direct dependencies it reveals. [pnpm settings](https://pnpm.io/settings)
4. **Cloudflare workflows.** Set up the pinned pnpm before configuring the pnpm cache in each GitHub Actions job, then install from the workspace root with `--frozen-lockfile`. Use the locked Vitest and Wrangler binaries. Keep D1 migration and queue setup ordering and run the Pages deploy command with `web/` as its working directory. Treat changes to the shared lockfile or workspace dependency policy as inputs to both Worker and Pages deployments. Keep POS source-only changes outside those deployment triggers.
5. **POS packaging.** Build from the workspace so the bundler can resolve shared source. Package the built POS with a production dependency tree using the pinned release's `pnpm deploy` workflow. Explicitly include `dist/`, `migrations/`, and the POS manifest in the artifact. Run its migrations and health check from an extracted artifact outside the repository to catch missing files and workspace-relative links. [pnpm deploy](https://pnpm.io/cli/deploy)

## Risks / Trade-offs

- A lockfile conversion can change versions or patch resolution. Inspect both package importers and compare important runtime and native tool dependencies before accepting the new lockfile.
- Strict package resolution can expose a transitive import formerly available through npm hoisting. Declare the dependency at its importing package and verify Worker, Pages, explainer, and POS entry points.
- A shared lockfile can trigger both Cloudflare deployments even when the resolution change only affects the POS. The conservative filter covers shared dependencies without trying to classify lockfile diffs in CI.

## Migration Plan

Base implementation on a branch that includes the POS changes from PR #145. Convert dependency policy, scripts, workflows and documentation together so CI and release runners can use the committed lockfile immediately. Verify from a clean checkout and preserve prior deploy artifacts for rollback. Reverting the migration restores the pair of npm lockfiles and npm-based workflows.
