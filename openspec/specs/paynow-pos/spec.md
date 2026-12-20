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
- **WHEN** the original generation request is repeated after a double-click or interrupted response, including after a later edit or void
- **THEN** the POS returns the current state of the original payment under the same reference and creates no duplicate

#### Scenario: A submission is reused with different inputs
- **WHEN** a repeated generation request changes the amount or normalized description from the original submission
- **THEN** the POS reports a conflict and leaves the transaction intact

### Requirement: Shopkeepers record receipt manually

The POS SHALL offer a Mark as received button below the pending payment's QR. The action SHALL record the authenticated shopkeeper and receipt time and transition the payment to received once. The POS SHALL describe the status as a shopkeeper-recorded confirmation and give the shopkeeper a way to start the next sale.

#### Scenario: Shopkeeper confirms the bank credit
- **WHEN** the shopkeeper sees the credit in their banking app and selects Mark as received on the current pending transaction
- **THEN** the POS persists and displays the received status and retires the active checkout QR

#### Scenario: A receipt action is repeated
- **WHEN** the shopkeeper retries the action on a payment already marked as received
- **THEN** the POS returns the received state with the original receipt time

#### Scenario: Receipt is submitted for an old amount or a voided transaction
- **WHEN** the shopkeeper selects Mark as received from a page shown before an amount edit or void
- **THEN** the POS shows the latest state and does not mark the transaction as received

### Requirement: POS data persists in a dedicated PostgreSQL database

The POS SHALL use its own PostgreSQL database for accounts, sessions, store settings and payment records. It SHALL let the shopkeeper reopen recent pending and received payments after reloading or signing in again.

#### Scenario: Checkout resumes after a reload
- **WHEN** the shopkeeper reopens a pending payment after refreshing the page
- **THEN** the POS shows the latest saved amount and matching QR under the same reference

#### Scenario: Storage is unavailable
- **WHEN** PostgreSQL cannot persist a new payment, amount edit, void, or receipt confirmation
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

### Requirement: Checkout accepts an optional transaction description

The POS SHALL accept an optional plain-text description of up to 120 characters after trimming surrounding whitespace. It SHALL persist the description and show it on the owner's payment detail and recent payments list when present. The description SHALL stay inside the POS.

#### Scenario: A described sale is created
- **WHEN** the shopkeeper creates a sale with a valid description and reopens it later
- **THEN** the POS displays the stored description as text and the QR still carries the standard PayNow reference

#### Scenario: The description is omitted
- **WHEN** the description is blank or whitespace only, or an existing sale predates descriptions
- **THEN** the POS shows the sale without a description

#### Scenario: The description exceeds the limit
- **WHEN** the shopkeeper submits a description longer than 120 characters after trimming
- **THEN** the POS shows an error, preserves the entered form values, and creates no payment

### Requirement: The shopkeeper can correct a pending amount

The POS SHALL let the owner edit the amount of a pending transaction using the same amount validation as checkout. It SHALL save the amount and replacement QR together and keep the original transaction reference, payee destination, and description.

#### Scenario: A pending amount is corrected
- **WHEN** the owner changes SGD 12.50 to SGD 10.00 on the current payment detail page
- **THEN** the detail and home page show SGD 10.00 and the POS serves a QR for SGD 10.00 under the same reference
- **AND** the POS tells the shopkeeper to use the new QR in place of any previously displayed copy

#### Scenario: An invalid correction is submitted
- **WHEN** the owner submits an invalid amount
- **THEN** the POS shows an amount error and preserves the saved amount and QR

### Requirement: The shopkeeper can void a pending transaction

The POS SHALL let the owner confirm voiding a pending transaction. It SHALL retain the record, mark its detail as voided, retire its QR and payment actions, and exclude it from the home page's recent payments before applying the list limit.

#### Scenario: A pending transaction is voided
- **WHEN** the owner confirms voiding a pending transaction
- **THEN** it disappears from the home page, its detail remains accessible to the owner, and its QR is unavailable from the POS
- **AND** the POS explains that voiding records the change in the POS and cannot cancel a PayNow transfer

#### Scenario: A void is retried
- **WHEN** the owner retries voiding a transaction already voided
- **THEN** the POS shows the existing voided outcome without recording another transition

### Requirement: Pending payment actions guard against conflicting changes

The POS SHALL allow amount changes and voiding only on owned pending transactions. A stale pending action SHALL report a conflict and show the latest transaction state without applying the stale action.

#### Scenario: Another shopkeeper or a finalized transaction is targeted
- **WHEN** a shopkeeper attempts to edit or void another owner's transaction, to edit their own received or voided transaction, or to void their own received transaction
- **THEN** the POS denies the action, leaves the record intact, and does not disclose another owner's transaction

#### Scenario: Two different actions use the same pending state
- **WHEN** an amount edit, void, or receipt confirmation races with a different action from the same pending state
- **THEN** at most one action changes the record and the losing action cannot overwrite the winner

### Requirement: Shopkeepers can choose the POS language

The POS SHALL offer a keyboard-accessible language switch for English and Simplified Chinese before and after sign-in. It SHALL remember the selected language in the same browser across reloads, return visits, and sign-out and sign-in. English SHALL be the default when no supported preference is available.

#### Scenario: First visit without a saved language
- **WHEN** a shopkeeper opens the POS without a saved language preference or with an unsupported preference
- **THEN** the POS opens in English and offers English and 简体中文 as language options

#### Scenario: Language is selected before Google sign-in
- **WHEN** a shopkeeper selects 简体中文 on the POS sign-in page, signs in with Google, and later signs out or reopens the site in the same browser
- **THEN** the POS continues to use Simplified Chinese until the shopkeeper selects English or clears the preference

#### Scenario: Language changes while viewing a payment
- **WHEN** a shopkeeper selects the other language from a payment detail page
- **THEN** the POS displays that payment in the selected language without applying a payment action

### Requirement: POS screens and feedback use the selected language

The POS SHALL localize its navigation, sign-in and store setup, checkout and recent payments, payment details, statuses and confirmations, and user-facing validation and errors. Page titles, accessible names and descriptions, and the document language SHALL match the selection. Transaction dates and times SHALL use the selected locale and Singapore time.

#### Scenario: The shopkeeper uses the counter in Chinese
- **WHEN** a shopkeeper in Simplified Chinese opens checkout, generates a QR, and edits, voids, or records receipt of a payment
- **THEN** the POS shows the relevant controls, status text, confirmation copy, and dates in Simplified Chinese, with accessible QR text in the same language

#### Scenario: The shopkeeper encounters an error
- **WHEN** sign-in fails, an amount is invalid, a payment is unavailable or stale, or a save fails
- **THEN** the POS explains the problem and available next action in the selected language

### Requirement: Locale changes preserve transaction data

The POS SHALL preserve transaction amounts in SGD, input validation, PayNow references and QR payloads, and the contents of store names and descriptions across languages.

#### Scenario: The same pending payment is shown in both languages
- **WHEN** a shopkeeper switches languages while viewing a pending payment
- **THEN** the displayed currency and amount, store name, description, and PayNow reference are preserved
- **AND** the QR decodes to the same destination, fixed amount, and reference
