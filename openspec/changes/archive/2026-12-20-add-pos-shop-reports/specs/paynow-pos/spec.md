# POS Shop Reports

## ADDED Requirements

### Requirement: Shop members can open the active shop report

With shared shops enabled, the POS SHALL offer Reports in the active shop's navigation to all its members. Each report and CSV request SHALL require sign-in and current membership in the requested active shop. Report controls generated for a shop SHALL stay bound to that shop. Both responses SHALL be private and non-cacheable.

#### Scenario: A shopkeeper opens Reports
- **WHEN** a member selects Reports from the active shop's navigation
- **THEN** the POS shows the shop name, totals, transactions and report controls for that shop

#### Scenario: Report access is no longer authorized
- **WHEN** an unauthenticated user, a non-member or a removed member requests a report or CSV
- **THEN** the POS returns no report totals or transaction data

#### Scenario: An old report tab targets a previous shop
- **WHEN** a member switches shops and uses a report or export link bound to the former shop
- **THEN** the POS asks them to reopen Reports without returning rows or totals for either shop

### Requirement: Reports filter transactions by Singapore billing date and status

The report SHALL default both dates to today in Singapore and include billing times from the start of From through the end of To in Singapore time. The report SHALL offer All statuses, Pending, Confirmed and Voided. Confirmed SHALL mean a transaction the POS records as Received.

#### Scenario: The shopkeeper filters a date range
- **WHEN** a member selects From and To dates and a status
- **THEN** the table includes only transactions billed on or between those dates in Singapore time whose current status matches the selection
- **AND** a transaction at midnight starting the From date is included and one at midnight after the To date is excluded

#### Scenario: The shopkeeper selects Voided
- **WHEN** a member filters for Voided
- **THEN** the report displays matching voided records with their saved amounts and descriptions

#### Scenario: A filter is invalid
- **WHEN** the user supplies an invalid calendar date, a From date after To, or an unsupported status
- **THEN** the POS reports a localized validation error and returns no expanded report or CSV data

### Requirement: Reports show billed and confirmed totals for the selected dates

The POS SHALL display Total billed and Total confirmed in SGD above the table for the entire selected billing date range. Total billed SHALL sum the current amounts of pending and received payments. Total confirmed SHALL sum the amounts of received payments. Status selection, sort order and pagination SHALL leave these totals unaffected.

#### Scenario: A sale is confirmed after its billing date
- **WHEN** a payment billed on Monday is confirmed on Tuesday
- **THEN** the payment adds to Monday's confirmed total after confirmation and contributes nothing to Tuesday's confirmed total

#### Scenario: Payments include an edited pending sale and a voided sale
- **WHEN** the selected range contains a pending sale changed from SGD 12.50 to SGD 10.00, a confirmed SGD 7.25 sale and a voided SGD 5.00 sale
- **THEN** the report shows SGD 17.25 billed and SGD 7.25 confirmed even when the table is filtered to Voided

#### Scenario: The selected dates have no transactions
- **WHEN** a member selects a range with no matching billing dates
- **THEN** both totals are SGD 0.00 and the report shows its empty state

### Requirement: Reports support sortable columns and configurable pagination

The table SHALL default to 100 rows per page and offer page sizes of 25, 50, 100 and 250. It SHALL support ascending and descending sorting by billed time, reference, amount, status and confirmation time across matching transactions. It SHALL default to newest billed first and use a stable order for ties.

#### Scenario: A result spans several pages
- **WHEN** a member navigates a report with 150 matching transactions using the default page size
- **THEN** the first page contains 100 rows and the second page contains 50 rows, with no gaps or overlaps for unchanged data

#### Scenario: The shopkeeper changes the ordering or page size
- **WHEN** a member changes the sort order or page size
- **THEN** the table returns to the first page, retains the date and status filters and uses the selected ordering or size

#### Scenario: The displayed language changes
- **WHEN** the member switches between English and Simplified Chinese while viewing a report
- **THEN** the POS translates report labels, controls, status text and feedback and preserves filters, sort and page selection

### Requirement: Shopkeepers can download the filtered report as CSV

The POS SHALL download a UTF-8 CSV attachment with every transaction matching the current date and status filters in the selected order, independent of the table page and page size. It SHALL include reference, description, amount in SGD, status, billed time and confirmation time, with stable headers and Singapore timestamps.

#### Scenario: A CSV is downloaded from a later page
- **WHEN** the user downloads a filtered report while viewing its second page
- **THEN** the CSV includes every matching transaction once in the chosen order and excludes other shops' transactions

#### Scenario: Descriptions contain spreadsheet-sensitive text
- **WHEN** a matching description contains commas, quotes, line breaks, Chinese text or leading spreadsheet formula syntax
- **THEN** the CSV preserves the field structure and text encoding and spreadsheet software treats formula-like descriptions as text

#### Scenario: The filter matches no transaction rows
- **WHEN** the member downloads a report with no matching transactions
- **THEN** the POS downloads a CSV containing its header row

## MODIFIED Requirements

### Requirement: Checkout accepts an optional transaction description

The POS SHALL accept an optional plain-text description of up to 120 characters after trimming surrounding whitespace. It SHALL persist the description and show it to shop members on the payment detail and recent payments list when present. The POS SHALL keep the description private to the shop's authenticated views and authorized report download.

#### Scenario: A described sale is created
- **WHEN** the shopkeeper creates a sale with a valid description and a member of the shop reopens it later
- **THEN** the POS displays the stored description as text and the QR still carries the standard PayNow reference

#### Scenario: The description is omitted
- **WHEN** the description is blank or whitespace only, or an existing sale predates descriptions
- **THEN** the POS shows the sale without a description

#### Scenario: The description exceeds the limit
- **WHEN** the shopkeeper submits a description longer than 120 characters after trimming
- **THEN** the POS shows an error, preserves the entered form values, and creates no payment
