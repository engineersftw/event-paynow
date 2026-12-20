# PayNow POS release verification

## MODIFIED Requirements

### Requirement: Production releases report public POS readiness

After publishing, the workflow SHALL check the POS health endpoint on the configured public hostname and report failure if the endpoint does not respond successfully within a bounded retry period. The health endpoint SHALL report the running build in an `X-POS-Build` response header, with the release's commit SHA in production and `dev` when none is configured, and its body SHALL remain `OK`. The workflow SHALL also report failure if, within the retry period, the public endpoint does not report the commit that was just deployed.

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
