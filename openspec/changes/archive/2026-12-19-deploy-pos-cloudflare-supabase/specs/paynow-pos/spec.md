# Spec Delta

## ADDED Requirements

### Requirement: Operators can release the production POS from GitHub Actions

The POS SHALL provide a dedicated, manually dispatched GitHub Actions workflow for releasing `main` to the production Cloudflare Container. Only one production POS release SHALL be active at a time.

#### Scenario: Operator dispatches a production release
- **WHEN** an authorized operator dispatches the POS workflow on `main` with the production environment configured
- **THEN** the workflow uses the selected `main` commit and targets the configured POS Worker and hostname

#### Scenario: A pull request or another branch is used
- **WHEN** a pull request runs its checks or the deployment workflow is dispatched against a branch other than `main`
- **THEN** the run does not obtain production credentials, apply production migrations, or deploy the POS

#### Scenario: A release is already running
- **WHEN** an operator dispatches another POS release during an active production release
- **THEN** the active release is allowed to finish and the runs do not overlap

### Requirement: POS database migrations gate deployment

The release workflow SHALL apply pending POS migrations to its dedicated Supabase PostgreSQL database before publishing a new Worker version. It SHALL report failures at the migration stage without proceeding to deployment.

#### Scenario: New database or pending migration
- **WHEN** the workflow starts against the configured database with unapplied migrations
- **THEN** it applies them in order and proceeds to deployment only after they succeed

#### Scenario: Migration fails
- **WHEN** the migration command exits unsuccessfully
- **THEN** the release fails before publishing a Worker version

#### Scenario: Release is retried after migrations were applied
- **WHEN** an operator reruns a release whose database migrations already succeeded
- **THEN** the workflow skips recorded migrations and can proceed to deployment

### Requirement: Production releases report public POS readiness

After publishing, the workflow SHALL check the POS health endpoint on the configured public hostname and report failure if the endpoint does not respond successfully within a bounded retry period.

#### Scenario: Container becomes ready
- **WHEN** the deployed POS responds successfully at its public health endpoint
- **THEN** the workflow reports a successful release

#### Scenario: The public readiness check fails
- **WHEN** the deployed POS fails to respond successfully within the retry period
- **THEN** the workflow reports that publication occurred and public readiness failed
