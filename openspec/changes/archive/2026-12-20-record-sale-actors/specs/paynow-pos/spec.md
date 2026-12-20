## ADDED Requirements

### Requirement: Sales record who created and voided them

The POS SHALL record the signed-in account that creates a sale and the account that voids it, in the same atomic write as the change itself, so a lost race records nobody. Sales that predate this requirement SHALL have no creator or voider. The existing record of who confirmed receipt SHALL be kept.

#### Scenario: A shopkeeper creates a sale
- **WHEN** a shop member generates a QR for a new sale
- **THEN** the sale records that member as its creator

#### Scenario: A repeated checkout submission
- **WHEN** the same checkout form is submitted twice
- **THEN** the sale keeps the creator recorded by the first submission

#### Scenario: A shopkeeper voids a pending sale
- **WHEN** a member voids a pending sale
- **THEN** the sale records that member as the one who voided it
- **AND** a void that loses a race against receipt records nobody

### Requirement: The payment page shows who acted

The payment page SHALL show, to members of the shop, who created the sale, who received it and who voided it, each with the date already shown where one exists. A person SHALL appear by their Google name, else their email, else "Shopkeeper". A line SHALL be omitted when nobody is recorded for it. The names and emails SHALL NOT appear in the QR payload or the description.

#### Scenario: A received sale
- **WHEN** a member opens a sale that one shopkeeper created and another received
- **THEN** the page shows "Created by" with the first and "Received by" with the second

#### Scenario: A voided sale
- **WHEN** a member opens a voided sale
- **THEN** the page shows "Created by" and "Voided by"

#### Scenario: An older sale
- **WHEN** a member opens a sale made before creators were recorded
- **THEN** no "Created by" line is shown and the rest of the page is unchanged

#### Scenario: An account without a profile
- **WHEN** the person has no stored name or email
- **THEN** the page shows "Shopkeeper"

#### Scenario: The language changes
- **WHEN** the page is shown in Simplified Chinese
- **THEN** the labels are in Chinese and the names and emails are unchanged

### Requirement: Reports show who created, confirmed and voided each sale

The report table SHALL show, for each transaction, who created it, who confirmed it and who voided it, using the same name, email or "Shopkeeper" wording as the payment page (the CSV differs, see the download requirement) and leaving a cell empty when nobody is recorded. The columns SHALL NOT change the report totals, filters, sort options or pagination.

#### Scenario: A report lists several shopkeepers
- **WHEN** a member opens a report containing sales created, confirmed and voided by different members
- **THEN** each row shows the matching people, and a sale made before creators were recorded shows no creator

#### Scenario: The language changes
- **WHEN** the member switches to Simplified Chinese
- **THEN** the column headings are in Chinese and the names and emails are unchanged

## MODIFIED Requirements

### Requirement: Shopkeepers can download the filtered report as CSV

The POS SHALL download a UTF-8 CSV attachment with every transaction matching the current date and status filters in the selected order, independent of the table page and page size. It SHALL include reference, description, amount in SGD, status, billed time and confirmation time, followed by the creator, the confirming member and the voiding member as `created_by`, `confirmed_by` and `voided_by`, each by Google name only ("Shopkeeper" when the person has no stored name) and never by email, with stable headers and Singapore timestamps. The new columns SHALL come last so the earlier columns keep their positions.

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
