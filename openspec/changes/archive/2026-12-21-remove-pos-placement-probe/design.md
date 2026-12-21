# Design

## Context

Deploy POS accepts three placement settings today. The probe setting keeps ordinary requests on `storefront` and routes a special health query to `storefront-apac-se`. The workflow checks both paths in that mode. Production already uses the direct `apac-se` setting.

## Goals / Non-Goals

- Remove the temporary candidate routing path and its workflow and documentation.
- Preserve the existing production instance name, Southeast Asia location hint, origin guard and default storefront.
- Container restart behavior and release verification timing are outside this change.

## Decisions

- Accept only `current` and `apac-se` in the release configuration. An unset value still selects `current`. An obsolete value fails configuration validation before publication.
- Remove the query-specific branch from the Worker router. A health request with a placement query follows normal routing for the configured mode.
- Run the existing HTTP and build ID checks against plain `/healthz`. Keep both checks and their bounded retries.
- Retain archived OpenSpec records as history.

## Risks / Trade-offs

- If a deployment environment still uses the obsolete setting, switch it to `apac-se` to serve from Southeast Asia or `current` to keep its default storefront before dispatching. The production setting should be verified before the first release.
