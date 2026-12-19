# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
