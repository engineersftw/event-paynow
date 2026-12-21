# Tasks

## 1. Placement and release

- [x] 1.1 Remove the probe mode from release configuration and the query-specific Worker branch. Update routing tests to cover both supported placements, the default, the origin guard and health routing with a legacy placement query. Verify that release configuration rejects the obsolete value.
- [x] 1.2 Remove the duplicate probe checks from Deploy POS. Verify that the workflow still checks HTTP readiness and the deployed build ID at public `/healthz` after publication.
- [x] 1.3 Replace the probe procedure in the POS README with direct placement and fallback instructions. Confirm that the obsolete mode appears only in historical records and intentional regression coverage outside this change.

## 2. Integration verification

- [x] 2.1 Run repository checks, the POS build and POS tests.

## Workflow follow-up

- Before the first production release with this change, verify that the deployment environment selects `apac-se`. Once deployed, verify that public `/healthz` reports the released commit and the storefront runs in the expected location.
