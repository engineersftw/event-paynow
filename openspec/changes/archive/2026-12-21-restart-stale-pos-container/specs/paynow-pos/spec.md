# PayNow POS container replacement

## ADDED Requirements

### Requirement: A release replaces a container running an older build

When the POS Worker has a release build configured, it SHALL check the build reported by the running container's health endpoint before serving requests with it. If the reported build differs from the configured release build, or the container reports none, the Worker SHALL stop that container and start a new one with the current configuration, once per mismatch, and serve requests from the new container. The Worker SHALL NOT restart a container whose reported build matches, SHALL NOT restart when no release build is configured, and SHALL NOT loop if a restarted container still reports a different build.

#### Scenario: A release is deployed while the old container is warm
- **WHEN** a request reaches the Worker after a release and the running container reports an older build
- **THEN** the container is replaced, the request is served by the new container, and the health endpoint reports the released build

#### Scenario: The container already runs the released build
- **WHEN** the running container reports the configured release build
- **THEN** it is not restarted and requests are served as before

#### Scenario: The container reports no build
- **WHEN** the running container's health response has no build header, as an older image would not
- **THEN** it is treated as a mismatch and replaced

#### Scenario: No release build is configured
- **WHEN** the Worker runs without a release build, such as a local or manual run
- **THEN** a running container is never restarted for its build

#### Scenario: The replacement still reports the wrong build
- **WHEN** a freshly started container still reports a different build
- **THEN** the Worker serves it without restarting again and logs that the build did not match, so the release's own build check can fail

#### Scenario: Several requests arrive during the replacement
- **WHEN** concurrent requests arrive while the container is being replaced
- **THEN** they wait for the same replacement and only one restart happens

#### Scenario: The release build check passes after a busy deploy
- **WHEN** a release is deployed while the POS is in use and the workflow then checks the public health endpoint
- **THEN** the endpoint reports the released build within the check's retry period
