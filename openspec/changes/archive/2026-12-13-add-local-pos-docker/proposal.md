# Proposal

## Why

Running the POS locally currently requires provisioning PostgreSQL and setting application credentials in the shell. A Docker Compose setup and an environment template give developers repeatable commands for starting the app and running its PostgreSQL integration tests.

## What Changes

- Add a POS Dockerfile and Compose setup under `apps/pos/` that build the workspace app, wait for PostgreSQL, apply the existing Drizzle migrations, and serve the POS on localhost.
- Add an independent Compose test database for the existing Vitest integration suite, including its Chromium checkout test.
- Load an optional local `.env` with dotenv before the Express server or migration command reads configuration. Add `apps/pos/env.example` with documented placeholders and local defaults.
- Document Docker startup, the local Google OAuth callback, and test commands in the POS guide.

## Capabilities

### New Capabilities

### Modified Capabilities

## Impact

This adds local development tooling and a POS runtime dependency on dotenv. The existing checkout behavior, PostgreSQL schema, CI services, and standalone production release remain the acceptance baseline.
