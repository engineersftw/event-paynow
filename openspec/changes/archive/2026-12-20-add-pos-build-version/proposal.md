# Proposal

## Why

The Deploy POS workflow reports success when `/healthz` returns 200, but an older container keeps passing that check. The last two releases succeeded while the live site still served an earlier build, and nothing in the workflow or the app says which build is running.

## What Changes

- The POS reports its build (the Git commit SHA of the release) in an `X-POS-Build` response header on `/healthz`. The response body stays `OK`. Local and test runs report `dev`.
- The release workflow passes the commit SHA into the generated Worker configuration, and the Worker passes it to the container as `POS_BUILD`.
- After publishing, the workflow waits (bounded) until the public `/healthz` reports the commit it just deployed. If the live site still reports another build, the run fails and says which build is live.

Out of scope: restarting or replacing a stale container from the Worker, rollback automation, and showing the build in the user interface. If the new check confirms a stale container, restarting it is a separate change.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` — the readiness check reports and verifies the deployed build.

## Impact

Affects `apps/pos/src/app.ts` and `config.ts`, `deploy/release.mjs`, `deploy/worker.js`, the Deploy POS workflow, tests and the POS README. No database or user-facing change. The container receives one more environment variable.
