# PayNow POS Cash Payments

## ADDED Requirements

### Requirement: Shopkeepers can record cash received at checkout

Checkout SHALL offer PayNow and Cash, with PayNow as the default action. A shop SHALL complete the existing PayNow destination setup before using either method. Selecting Record cash received SHALL create one confirmed Cash sale using the checkout amount and optional description. The POS SHALL save the reference, confirmation time and acting shopkeeper with the sale. Cash SHALL carry no PayNow payload or QR.

#### Scenario: A shopkeeper records physical cash received
- **WHEN** a shopkeeper enters SGD 12.50 and selects Record cash received
- **THEN** the POS opens the saved Cash sale as received with the amount, reference, confirmation time and acting shopkeeper
- **AND** the detail offers a way to start the next sale and provides no QR, amount edit, void or receipt action

#### Scenario: A shop has yet to configure a PayNow destination
- **WHEN** a shopkeeper without a configured shop opens checkout or attempts a Cash submission directly
- **THEN** the POS prompts for the existing shop setup and records no sale

#### Scenario: A Cash submission is retried or reused
- **WHEN** the same checkout submission is retried with the same method, amount and normalized description
- **THEN** the POS returns the same sale and confirmation time
- **AND** if that submission is reused with a different method, amount or description, the POS reports a conflict and preserves the original sale

#### Scenario: An invalid or stale Cash submission is received
- **WHEN** a shopkeeper submits invalid Cash inputs, submits from a previous active shop, or attempts to submit without authorization
- **THEN** the POS returns the appropriate validation or access response and records no sale

#### Scenario: Someone requests a QR for a confirmed Cash sale
- **WHEN** a shop member requests the Cash sale's QR image URL directly
- **THEN** the POS returns no QR image

### Requirement: Shop records and reports identify the payment method

The POS SHALL show the localized payment method on recent payments, detail and report rows. Existing sales SHALL be classified as PayNow. Confirmed Cash sales SHALL contribute to billed and confirmed report totals on their billing date, using the existing status and date rules.

#### Scenario: A shop has both Cash and PayNow sales
- **WHEN** a member opens payment history or a report for the shop
- **THEN** Cash and PayNow rows identify their method, and Cash appears as confirmed in the report
- **AND** billed and confirmed totals include the Cash amount once each for the billing date

#### Scenario: A previously issued PayNow sale is reopened after upgrade
- **WHEN** the shopkeeper opens a PayNow record that predates payment method tracking
- **THEN** it is labeled PayNow and retains its original reference, status, amount and QR behavior

## MODIFIED Requirements

### Requirement: Checkout generates a fixed-amount PayNow QR

For a PayNow sale, the POS SHALL accept a positive SGD amount with up to two decimal places within the supported range. Generate SHALL create a pending payment in PostgreSQL before displaying a scannable SGQR PayNow QR containing the configured destination, fixed SGD amount and unique reference. The screen SHALL show the amount, reference and payment status.

#### Scenario: Generate a QR for a sale
- **WHEN** the shopkeeper enters 12.50 and selects the PayNow action
- **THEN** the POS displays the pending payment and a QR that decodes to the configured PayNow destination, SGD 12.50 and that payment's reference

#### Scenario: Invalid amount
- **WHEN** the shopkeeper submits a blank, zero, negative, over-limit or over-precision amount
- **THEN** the POS shows an amount error and creates no payment

#### Scenario: The same submission is retried
- **WHEN** the original generation request is repeated after a double-click or interrupted response, including after a later edit or void
- **THEN** the POS returns the current state of the original payment under the same reference and creates no duplicate

#### Scenario: A submission is reused with different inputs
- **WHEN** a repeated generation request changes the method, amount or normalized description from the original submission
- **THEN** the POS reports a conflict and leaves the transaction intact

### Requirement: Shopkeepers record receipt manually

The POS SHALL offer a Mark as received button below the pending PayNow payment's QR. Any member of the shop SHALL be able to record receipt. The action SHALL record the authenticated member and receipt time and transition the payment to received once. The POS SHALL describe the status as a shopkeeper-recorded confirmation and give the shopkeeper a way to start the next sale.

#### Scenario: Shopkeeper confirms the bank credit
- **WHEN** the shopkeeper sees the credit in their banking app and selects Mark as received on the current pending transaction
- **THEN** the POS persists and displays the received status and retires the active checkout QR

#### Scenario: A receipt action is repeated
- **WHEN** the shopkeeper retries the action on a payment already marked as received
- **THEN** the POS returns the received state with the original receipt time

#### Scenario: Receipt is submitted for an old amount or a voided transaction
- **WHEN** the shopkeeper selects Mark as received from a page shown before an amount edit or void
- **THEN** the POS shows the latest state and does not mark the transaction as received

#### Scenario: A different shop member confirms receipt
- **WHEN** a member confirms receipt for a pending payment created by another member
- **THEN** the POS records the confirming member's account and shows the received status to members of the shop

### Requirement: Checkout accepts an optional transaction description

The POS SHALL accept an optional plain-text description of up to 120 characters after trimming surrounding whitespace. It SHALL persist the description and show it to shop members on the payment detail and recent payments list when present. The POS SHALL keep the description private to the shop's authenticated views and authorized report download.

#### Scenario: A described sale is created
- **WHEN** the shopkeeper creates a PayNow sale with a valid description and a member of the shop reopens it later
- **THEN** the POS displays the stored description as text and the QR still carries the standard PayNow reference

#### Scenario: The description is omitted
- **WHEN** the description is blank or whitespace only, or an existing sale predates descriptions
- **THEN** the POS shows the sale without a description

#### Scenario: The description exceeds the limit
- **WHEN** the shopkeeper submits a description longer than 120 characters after trimming
- **THEN** the POS shows an error, preserves the entered form values, and creates no payment

### Requirement: Shopkeepers can download the filtered report as CSV

The POS SHALL download a UTF-8 CSV attachment with every transaction matching the current date and status filters in the selected order, independent of the table page and page size. It SHALL include reference, description, amount in SGD, status, billed time and confirmation time, followed by the creator, the confirming member and the voiding member as `created_by`, `confirmed_by` and `voided_by`, each by Google name only ("Shopkeeper" when the person has no stored name) and never by email, with stable headers and Singapore timestamps. The POS SHALL preserve these column positions and append `payment_method` with stable values of `paynow` or `cash`.

#### Scenario: A CSV is downloaded from a later page
- **WHEN** the user downloads a filtered report while viewing its second page
- **THEN** the CSV includes every matching transaction once in the chosen order and excludes other shops' transactions

#### Scenario: Descriptions contain spreadsheet-sensitive text
- **WHEN** a matching description contains commas, quotes, line breaks, Chinese text or leading spreadsheet formula syntax
- **THEN** the CSV preserves the field structure and text encoding and spreadsheet software treats formula-like descriptions as text

#### Scenario: The filter matches no transaction rows
- **WHEN** the member downloads a report with no matching transactions
- **THEN** the POS downloads a CSV containing its header row

#### Scenario: Who acted is exported
- **WHEN** the member downloads a report with sales created by one shopkeeper and confirmed or voided by another
- **THEN** each row carries the creator and the confirming or voiding member in the new columns, and a sale with nobody recorded has empty cells

#### Scenario: A person has an email but no name
- **WHEN** a recorded person has a stored email and no stored name
- **THEN** the CSV shows "Shopkeeper" and does not contain the email

#### Scenario: A profile name looks like a formula
- **WHEN** a person's Google name begins with `=`, `+`, `-` or `@`
- **THEN** the CSV treats it as text, with the same quoting rules as descriptions

#### Scenario: Cash and PayNow sales are exported
- **WHEN** a member downloads a report containing Cash and PayNow sales
- **THEN** the last column contains `cash` and `paynow` respectively, with all earlier columns in their existing positions

### Requirement: Sales record who created and voided them

The POS SHALL record the signed-in account that creates a sale and the account that voids it, in the same atomic write as the change itself, so a lost race records nobody. Sales that predate this requirement SHALL have no creator or voider. The existing record of who confirmed receipt SHALL be kept.

#### Scenario: A shopkeeper creates a sale
- **WHEN** a shop member generates a PayNow QR or records Cash received for a new sale
- **THEN** the sale records that member as its creator

#### Scenario: A repeated checkout submission
- **WHEN** the same checkout form is submitted twice
- **THEN** the sale keeps the creator recorded by the first submission

#### Scenario: A shopkeeper voids a pending sale
- **WHEN** a member voids a pending sale
- **THEN** the sale records that member as the one who voided it
- **AND** a void that loses a race against receipt records nobody

### Requirement: The POS home URL introduces the app to signed-out visitors

A signed-out request for the POS home page SHALL receive a public landing page. It SHALL explain that shopkeepers enter an SGD amount, show a fixed-amount PayNow QR, verify the bank credit and record receipt manually. It SHALL also explain that shops can record physical cash received. The page SHALL offer an accessible Google sign-in action and use the selected POS language, including English by default.

#### Scenario: A shopkeeper discovers the app
- **WHEN** a visitor opens `/` without a signed-in session
- **THEN** the POS returns the product explanation and a Google sign-in action in the initial HTML
- **AND** the visitor can read the explanation without a shop or access to any transaction data

#### Scenario: Reports are available
- **WHEN** the landing page is served with shared shops enabled
- **THEN** it mentions reviewing and exporting shop transactions

#### Scenario: A visitor changes language
- **WHEN** a signed-out visitor switches to Simplified Chinese
- **THEN** the landing page returns in Simplified Chinese with the explanation, language control and working sign-in action

#### Scenario: A shopkeeper opens the POS after signing in
- **WHEN** an authenticated shopkeeper opens the same home URL
- **THEN** checkout, shop selection or store setup opens according to their existing account and active shop

#### Scenario: A private link is opened signed out
- **WHEN** a signed-out visitor opens a protected POS URL
- **THEN** the POS requires sign-in and returns no private shop or transaction data
