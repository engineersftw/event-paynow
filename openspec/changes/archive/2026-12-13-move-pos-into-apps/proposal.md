# Proposal

## Why

The Telegram bots now live under `apps/`, while the standalone PayNow POS still sits at the repository root. Moving the POS alongside the bots gives deployable applications a consistent home in the pnpm workspace.

## What Changes

- Move the POS source, tests, PostgreSQL migrations, package configuration, and deployment guide from `pos/` to `apps/pos/`.
- Discover POS through the existing `apps/*` workspace pattern and update the lockfile and current repository references to the new path.
- Keep the `paynow-pos` package name and its existing package-filtered build, test, and standalone release commands.
- **BREAKING** for scripts and hosting configuration that point directly to the old `pos/` checkout path.

## Capabilities

### New Capabilities

### Modified Capabilities

## Impact

The change affects the checkout layout and workspace metadata. The existing Node release layout, PostgreSQL migration history, Google sign-in configuration, and checkout behavior provide the compatibility baseline. The POS continues to deploy independently of the bots.
