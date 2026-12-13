# Proposal

## Why

The repository now has two package manifests and separate npm lockfiles for Event PayNow and the standalone POS. A pnpm workspace gives development, CI, and release builds one dependency graph and one reproducible install.

## What Changes

- Add a root pnpm workspace and a single committed lockfile for the existing root and POS packages.
- Pin the pnpm version and carry forward dependency overrides and the existing limits on dependency install scripts.
- Switch GitHub Actions and developer commands to pnpm. Verify the Worker, Pages, and POS build and release paths from a fresh checkout.
- **BREAKING** for development and automation. Workspace installs and the POS release artifact move to pnpm.

## Capabilities

### New Capabilities

### Modified Capabilities

## Impact

This is a repository tooling change. It affects both package manifests, installation, CI caching, Cloudflare release workflows and the POS deployment guide. The existing application entry points and service contracts provide the acceptance baseline.
