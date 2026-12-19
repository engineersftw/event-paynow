# Design

## Context

The POS is currently an explicit `pos` entry in `pnpm-workspace.yaml`. The workspace already discovers `apps/telegram-bots` through `apps/*`. CI builds POS by package name, and the app resolves its QR dependency through `workspace:*`. Its migration runner resolves SQL files relative to its module, and the production bundle includes `dist/`, `migrations/`, and production dependencies.

## Goals / Non-Goals

**Goals**

- Keep install, build, test, and release commands usable from the workspace root.
- Preserve a self-contained release that runs from a directory outside the checkout.

**Non-Goals**

- Changes to POS hosting, database schema, OAuth settings, package names, or bot deployment rules.

## Decisions

1. Move the entire POS directory to `apps/pos/`. Remove the explicit `pos` workspace entry and refresh the existing lockfile with the pinned pnpm version. Keep the package name `paynow-pos` so the current CI build and developer filters can keep selecting it by name.
2. Move source, tests, and migrations together so their package-relative paths remain valid. Keep the `workspace:*` QR dependency and the release file list. Update the root README's project tree and deployment link. Review current references to the checkout path and preserve archived OpenSpec history.
3. Keep bot deployment filters as they are. A change limited to `apps/pos/` should select no Cloudflare bot jobs. The relocation also changes the shared lockfile, which remains an input to both bot builds and can select both on merge.

## Risks / Trade-offs

- A stale importer or a broken workspace link can pass in an existing checkout. Verify a clean frozen install, confirm the package resolves only at `apps/pos/`, and check the lockfile for unrelated dependency changes.
- A build can work in the monorepo while the release fails on the host. Extract the production bundle outside the checkout, confirm the bundled QR library resolves there, and run the Node server and migration entry points using disposable PostgreSQL.
- Host automation that builds from a repository path may still use `pos/`. Document `apps/pos/` for checkout-based deployments and keep the package-filtered release procedure.

## Migration Plan

Land the directory move, lockfile, and documentation together. Use the current production packaging procedure for the next POS release. Retain the existing migration filenames and database configuration. Roll back by redeploying the previous release artifact or reverting the repository move.
