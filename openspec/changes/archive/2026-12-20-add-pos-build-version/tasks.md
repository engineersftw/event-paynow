# Tasks

## 1. Report the build

- [x] 1.1 Make `/healthz` send `X-POS-Build` from `POS_BUILD` (default `dev`) with the body still `OK`. Add the variable to the config reader if it validates the environment. Test the header and the unchanged body.
- [x] 1.2 Add `POS_BUILD` to the generated Worker `vars` in `release.mjs configure` from `GITHUB_SHA` (40 hex characters, else `dev`) and pass it to the container environment in `deploy/worker.js`. Unit-test the generated config for a valid SHA, an invalid value and no value.

## 2. Verify in the workflow

- [x] 2.1 Extend the Verify public POS health step to wait for `X-POS-Build` to equal `$GITHUB_SHA` (24 tries, 10 seconds apart), for `/healthz` and the placement probe path, and to fail with the live and deployed values. Check the script with a stubbed curl for matching, delayed, mismatched and missing header cases.
- [x] 2.2 Update the POS README's Cloudflare section to describe the build check and how to read the live build with `curl -sI <origin>/healthz`. Run the POS build, Biome and the PostgreSQL-backed suite.
