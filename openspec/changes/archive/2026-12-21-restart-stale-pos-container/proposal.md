# Proposal

## Why

A release cannot replace a POS container that is already running. The Worker starts the container only when none is running, and a container stays warm until it has had five minutes without requests. Release 50724836497 published the new Worker and applied the migration, but `/healthz` kept reporting the previous build, so the build check failed and the release needed manual help. Any release made while shopkeepers are using the POS can fail this way.

## What Changes

- The Worker compares the build the running container reports in `X-POS-Build` with the build it was released with (`POS_BUILD`). If they differ, it stops that container and starts a fresh one, once, before serving the request.
- The comparison uses the readiness probe the Worker already makes, so it adds no request.
- It does nothing when the Worker has no release build (`dev` or unset), so local runs and manual deploys are unaffected.
- The restart logic lives in a small module with a fake-container unit test, because the real container cannot run in the test suite.

Out of scope: gradual or zero-downtime rollouts, restarting for any reason other than a build mismatch, and changes to the workflow's build check, which stays as the final verification.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` — a release replaces a running container that reports an older build.

## Impact

Affects `apps/pos/deploy/worker.js`, a new `apps/pos/deploy/container-build.js`, a unit test, the POS README and the release verification. Shopkeepers see a few seconds of delay on the first request after a release whose container was stale; a request in flight at that moment may fail once. No database or schema change.
