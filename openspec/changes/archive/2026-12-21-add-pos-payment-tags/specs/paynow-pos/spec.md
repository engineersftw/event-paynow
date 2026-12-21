# Spec Delta

## ADDED Requirements

### Requirement: Checkout accepts optional shop tags

A PayNow or Cash sale SHALL accept zero to ten tags of up to 40 characters each. Any shop member SHALL be able to select existing tags or create new tags inline. The picker SHALL suggest only the active shop's tags on focus and while typing. Tag names SHALL be trimmed and matched without regard to case. The POS SHALL save the tags with the sale and keep them visible only in authorized shop views and exports.

#### Scenario: A shopkeeper adds labels at checkout
- **WHEN** a shopkeeper focuses the Tags field and types a partial label
- **THEN** the POS suggests existing tags on focus and filters the suggestions as the shopkeeper types
- **AND** the shopkeeper can select or remove multiple tags with touch or keyboard and create a tag when there is no matching name

#### Scenario: A tag already exists with different capitalization
- **WHEN** shopkeepers save sales using the same tag name with different casing or surrounding whitespace
- **THEN** both sales use the same shop tag and each sale displays it once

#### Scenario: A tagged sale is saved or retried
- **WHEN** a shopkeeper submits a tagged PayNow or Cash sale and retries the same original submission
- **THEN** the POS returns the same sale without creating duplicate tag links or reverting later edits
- **AND** a cancelled or rejected draft creates neither a sale nor its new tags

#### Scenario: An untagged payment is viewed
- **WHEN** a shopkeeper opens the details or Recent payments for an existing sale or one saved without tags
- **THEN** the POS displays the payment without tags

### Requirement: Shopkeepers can edit sale descriptions and tags

Any member of an active shop SHALL be able to edit or clear the description and tags on a pending or confirmed payment. Edits SHALL use checkout's validation and tag picker and save both fields together. The POS SHALL preserve the amount, status, reference, QR and attribution. A stale edit SHALL show a conflict and preserve the latest saved details.

#### Scenario: A shopkeeper corrects a confirmed sale
- **WHEN** a member edits the description and adds or removes tags on a confirmed sale
- **THEN** the changes appear in payment details, Recent payments, Reports and its CSV
- **AND** the original sale amount, receipt attribution, and payment status remain the same

#### Scenario: The payment cannot be edited
- **WHEN** a member targets a voided sale or an inactive shop, or the account no longer has access to the selected shop
- **THEN** the POS rejects the edit without saving new tags or disclosing details to a non-member

#### Scenario: A newer edit or void wins
- **WHEN** a details form is submitted after another shopkeeper changes its saved details or voids the payment
- **THEN** the POS reports a conflict and does not overwrite the latest state

### Requirement: Shopkeepers can filter reports by payment tags

Reports SHALL show each sale's current tags and offer a tag filter scoped to the active shop. A row SHALL match when it satisfies the date and status filters and carries at least one selected tag. An empty tag selection SHALL show all matching rows. The selected tags SHALL persist across paging, sorting and language changes. Header totals SHALL continue to cover the selected dates.

#### Scenario: A payment matches several tags
- **WHEN** an operator filters by multiple tags and a payment carries more than one selected tag
- **THEN** the report lists the payment once
- **AND** pagination and CSV export use the same filtered set

## MODIFIED Requirements

### Requirement: Pending payment actions guard against conflicting changes

The POS SHALL allow amount changes and voiding only on pending transactions of a shop the acting shopkeeper belongs to. A stale pending action SHALL report a conflict and show the latest transaction state without applying the stale action.

#### Scenario: Another shopkeeper or a finalized transaction is targeted
- **WHEN** a user attempts to change the amount of or void a transaction for a shop they do not belong to, to change the amount of a received or voided transaction in their shop, or to void a received transaction in their shop
- **THEN** the POS denies the action, leaves the record intact, and does not disclose the transaction to a non-member

#### Scenario: Two different actions use the same pending state
- **WHEN** an amount edit, void, or receipt confirmation races with a different action from the same pending state
- **THEN** at most one action changes the record and the losing action cannot overwrite the winner

### Requirement: Shopkeepers can download the filtered report as CSV

The POS SHALL download a UTF-8 CSV attachment with every transaction matching the current date, status and tag filters in the selected order, independent of the table page and page size. It SHALL include reference, description, amount in SGD, status, billed time and confirmation time, followed by the creator, the confirming member and the voiding member as `created_by`, `confirmed_by` and `voided_by`, each by Google name only ("Shopkeeper" when the person has no stored name) and never by email, with stable headers and Singapore timestamps. The POS SHALL preserve these column positions and append `payment_method` with stable values of `paynow` or `cash`, followed by a `tags` column containing a JSON array of tag names or an empty cell for untagged sales.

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
- **THEN** the `payment_method` column contains `cash` and `paynow` respectively, with all existing columns in their existing positions

#### Scenario: Tags contain punctuation or non-Latin text
- **WHEN** a shopkeeper exports sales whose tags contain commas, quotes, Chinese text or formula-like strings
- **THEN** the CSV preserves each tag as text inside its payment row without changing the field boundaries
