# Design

## Context

The Worker starts the container only when `container.running` is false, with environment built from the Worker's variables. The workflow publishes with `wrangler deploy` from a generated config (`release.mjs configure` writes `vars`). The final step checks only the HTTP status of `/healthz`, which an old container also satisfies. The `/healthz` body is `OK`, used by the container readiness loop and a test.

## Goals / Non-Goals

**Goals:** Make the running build observable from outside and make the release fail loudly when the live build is not the one just deployed.

**Non-Goals:** Replacing a stale container, changing the readiness loop, or exposing the build to users.

## Decisions

### Report the build in a header, not the body

`/healthz` keeps the body `OK` and adds `X-POS-Build: <value>` from `process.env.POS_BUILD`, defaulting to `dev`. Header keeps the existing body test and the container readiness loop unchanged, and the Worker forwards container headers untouched. The value is a commit SHA, not secret.

### Carry the SHA through the existing variable path

`release.mjs configure` adds `POS_BUILD` to the generated Worker `vars` from `GITHUB_SHA` (the full SHA, validated as 40 hex characters; `dev` when absent so local use works). `PosContainer.startAndWait` adds `POS_BUILD` to the container `env`. This reports the build the container was started with, so a container that survived the deploy still reports its old value. That is the case to catch.

### The workflow compares the live header to the deployed commit

The existing `check_health` keeps its 200 check. A second loop reads the `X-POS-Build` header (`curl --head` style) up to 24 times at 10-second intervals (about 4 minutes) and succeeds when it equals `$GITHUB_SHA`. On timeout it prints `live build <x>, deployed <sha>` and fails. The same loop runs against `/healthz?placement=apac-se` when the probe placement is configured. A header that is missing is reported as `none`, which covers a pre-change container.

## Risks / Trade-offs

- The first release after this change compares against a container that does not send the header. If the container is replaced, the check passes. If it is not, the run fails with `none`, which is the intended signal.
- Four minutes may be too short or too long for a real rollout. It is a constant in the workflow and easy to change after the first runs.
- A failing check marks the release failed although the Worker and migrations were applied. The failure message says so, as the existing readiness failure does.
- The build value is public. It reveals only a commit SHA of a public repository.

## Migration Plan

Merge, then run Deploy POS. No database change. Rollback is reverting the commit; the header is ignored by older workflow versions.
