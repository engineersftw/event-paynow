# Tasks

## 1. Replace a stale container

- [x] 1.1 Add `deploy/container-build.js` with `ensureCurrentContainer` as designed: compare the reported build with the release build, destroy and restart once on a mismatch or missing header, skip when the release build is unset or `dev`, never loop. Unit-test it with a fake container, including a destroy that takes a few polls and a replacement that still reports the wrong build.
- [x] 1.2 Use it in `PosContainer.startAndWait` with the readiness probe's `x-pos-build` header, keeping the single shared start promise so concurrent requests cause one restart. Keep the existing readiness behaviour and error when a container never becomes ready.

## 2. Documentation and verification

- [x] 2.1 Update the POS README's Cloudflare section to say a release replaces a running container that reports an older build, and what to check if the build check still fails. Run the POS build, Biome and the PostgreSQL-backed suite.
