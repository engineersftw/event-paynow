# paynow-pos Specification

## Purpose

Give shopkeepers a browser-based checkout for issuing fixed-amount PayNow QRs at a physical counter and recording when they receive payment.

## Requirements

### Requirement: Shopkeepers sign in and access their own store

The POS SHALL offer Google sign-in and sign-out. It SHALL restrict store settings, QR generation, payment records and receipt actions to the authenticated shopkeeper who owns the store.

#### Scenario: Returning shopkeeper signs in
- **WHEN** a shopkeeper signs in again with the same Google account
- **THEN** the POS opens their existing store and recent payments

#### Scenario: A session ends
- **WHEN** the shopkeeper signs out or their session expires
- **THEN** the POS requires sign-in for subsequent protected requests

#### Scenario: Shopkeeper requests another store's payment
- **WHEN** a signed-in shopkeeper requests or attempts to update a payment owned by another store
- **THEN** the POS denies access without disclosing the payment or changing its status

### Requirement: Shopkeepers configure a PayNow destination

The POS SHALL let a shopkeeper save one store profile with a display name and a PayNow proxy using a Singapore mobile number or UEN. It SHALL require a validly formatted proxy before issuing a QR and ask the shopkeeper to confirm that the destination is registered for PayNow.

#### Scenario: Store setup is required
- **WHEN** a signed-in shopkeeper with no store profile opens checkout
- **THEN** the POS prompts for store setup before enabling Generate

#### Scenario: The shopkeeper changes the payee
- **WHEN** the shopkeeper saves a new PayNow destination
- **THEN** new payments use the new destination and previously issued payments retain their original destination

### Requirement: Checkout generates a fixed-amount PayNow QR

The POS SHALL accept a positive SGD amount with up to two decimal places within the supported range. Generate SHALL create a pending payment in PostgreSQL before displaying a scannable SGQR PayNow QR containing the configured destination, fixed SGD amount and unique reference. The screen SHALL show the amount, reference and payment status.

#### Scenario: Generate a QR for a sale
- **WHEN** the shopkeeper enters 12.50 and selects Generate
- **THEN** the POS displays the pending payment and a QR that decodes to the configured PayNow destination, SGD 12.50 and that payment's reference

#### Scenario: Invalid amount
- **WHEN** the shopkeeper submits a blank, zero, negative, over-limit or over-precision amount
- **THEN** the POS shows an amount error and creates no payment

#### Scenario: The same submission is retried
- **WHEN** a generation request is repeated after a double-click or interrupted response
- **THEN** the POS returns the original payment and reference without creating a duplicate

### Requirement: Shopkeepers record receipt manually

The POS SHALL offer a Mark as received button below the pending payment's QR. The action SHALL record the authenticated shopkeeper and receipt time and transition the payment to received once. The POS SHALL describe the status as a shopkeeper-recorded confirmation and give the shopkeeper a way to start the next sale.

#### Scenario: Shopkeeper confirms the bank credit
- **WHEN** the shopkeeper sees the credit in their banking app and selects Mark as received
- **THEN** the POS persists and displays the received status and retires the active checkout QR

#### Scenario: A receipt action is repeated
- **WHEN** the shopkeeper retries the action on a payment already marked as received
- **THEN** the POS returns the received state with the original receipt time

### Requirement: POS data persists in a dedicated PostgreSQL database

The POS SHALL use its own PostgreSQL database for accounts, sessions, store settings and payment records. It SHALL let the shopkeeper reopen recent pending and received payments after reloading or signing in again.

#### Scenario: Checkout resumes after a reload
- **WHEN** the shopkeeper reopens a pending payment after refreshing the page
- **THEN** the POS shows the same amount, reference and QR

#### Scenario: Storage is unavailable
- **WHEN** PostgreSQL cannot persist a new payment or receipt confirmation
- **THEN** the POS shows a retryable error and displays success only after persistence is confirmed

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
