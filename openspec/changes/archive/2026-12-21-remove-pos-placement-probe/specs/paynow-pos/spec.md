# Spec Delta

## MODIFIED Requirements

### Requirement: Production releases report public POS readiness

After publishing, the workflow SHALL check public `/healthz` on the configured hostname and serving storefront. It SHALL fail unless the endpoint returns success and reports the deployed commit within a bounded retry period. The endpoint SHALL return `OK` and report the running build in `X-POS-Build`, using the production commit SHA or `dev` when no build is configured. Placement query parameters SHALL have no effect on storefront selection.

#### Scenario: Container becomes ready
- **WHEN** the deployed POS responds successfully at its public health endpoint and reports the deployed commit
- **THEN** the workflow reports a successful release

#### Scenario: The public readiness check fails
- **WHEN** the deployed POS fails to respond successfully within the retry period
- **THEN** the workflow reports that publication occurred and public readiness failed

#### Scenario: An older build is still serving
- **WHEN** the public health endpoint responds successfully but reports a different build than the deployed commit for the whole retry period
- **THEN** the workflow fails and names the build that is live and the commit that was deployed

#### Scenario: The new build appears after a short delay
- **WHEN** the endpoint reports an older build at first and the deployed commit before the retry period ends
- **THEN** the workflow reports a successful release

#### Scenario: A local run reports no release
- **WHEN** the POS runs outside a release
- **THEN** `/healthz` responds `OK` and reports the build as `dev`

#### Scenario: A caller includes a placement query
- **WHEN** a caller requests public health with a placement query parameter
- **THEN** the health request uses the same storefront selection as plain `/healthz`
