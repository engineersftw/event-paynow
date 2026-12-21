# Design

## Context

`PosContainer.startAndWait` (`apps/pos/deploy/worker.js`) starts the container only if `container.running` is false, then loops on a `GET /healthz` readiness probe. Each request calls `startAndWait` (the shared promise clears when it finishes), so the probe runs on every request. Since `add-pos-build-version`, `/healthz` returns `X-POS-Build` from the `POS_BUILD` the container was started with, and the Worker has its own `POS_BUILD` from the release config. The container environment is fixed at start, so a container that outlives a release keeps the old value. Cloudflare's container API provides `destroy()` and `running`.

## Goals / Non-Goals

**Goals:** A release always ends with the new build serving, with no manual step; no extra requests; testable without Cloudflare.

**Non-Goals:** Zero downtime, rollbacks, or restarts for other reasons.

## Decisions

### Detect with the existing probe

The readiness loop already reads `/healthz`. Keep the response, read `x-pos-build`, and compare it with `this.env.POS_BUILD` in one place. This costs no extra request and uses the same signal the workflow checks, so the Worker and the release agree on what "current" means.

### Restart once, then continue

On a mismatch while `container.running`, call `container.destroy()`, wait until `container.running` is false (bounded, 10 tries 500 ms apart), start a container with the same environment, and run the readiness loop again. Only one restart is allowed per `startAndWait`. If the new container still reports a different build, log a short message and serve it. This avoids restart loops from, for example, a stale image, and leaves the release's build check to fail.

### Do nothing without a release build

When `POS_BUILD` is unset or `dev`, skip the comparison. Manual deploys and local runs keep today's behaviour.

### Serialize with the existing shared promise

Concurrent requests already share one `this.starting` promise, so only one request performs the destroy and start; the rest await it.

### Put the logic in a testable module

Create `deploy/container-build.js` exporting `ensureCurrentContainer({ container, expected, probe, startOptions, wait })`, where `probe()` returns the reported build and `container` is any object with `running`, `start`, `destroy`. `worker.js` calls it. A unit test drives it with a fake container for: matching, mismatching, missing header, `dev`, still-wrong-after-restart, and a destroy that takes a few polls. The real Cloudflare behaviour is confirmed by the first release that finds a stale container.

## Risks / Trade-offs

- The request that triggers the restart waits for a cold start (seconds), and requests already in flight on the old container may fail once. This happens once per stale release.
- `destroy()` followed by `start()` may need a brief wait; the bounded poll covers it, and a start failure surfaces as the existing "container did not become ready" error.
- The Cloudflare behaviour cannot be exercised in tests. If it differs from the documentation, the release's build check still fails loudly, as it does today.
- A flapping `POS_BUILD` (two Workers with different builds on one container) cannot happen because each release replaces the Worker.

## Migration Plan

Ship with a normal release. The first release after this one may still find the old Worker's container; the new Worker then replaces it. No data, schema or configuration change. Rollback means reverting the commit.
