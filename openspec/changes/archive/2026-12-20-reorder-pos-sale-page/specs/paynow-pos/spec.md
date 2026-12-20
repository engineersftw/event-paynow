# PayNow POS sale page layout

## ADDED Requirements

### Requirement: The payment page leads with the amount and description

The payment page SHALL show, after the shop name, the amount and then the transaction description when one exists, before any other detail. The status, payment method and reference SHALL appear together in one group after the QR code when the page shows a QR, and directly after the amount and description when it does not. The QR code, payment actions and the content of every detail SHALL be unchanged.

#### Scenario: A pending PayNow sale is opened on a phone
- **WHEN** a shopkeeper opens a pending PayNow payment at 320 px width
- **THEN** the amount and, if present, the description appear above the QR code
- **AND** the status, payment method and reference appear below the QR code

#### Scenario: A sale has no description
- **WHEN** the payment has no description
- **THEN** the QR code follows the amount directly and no empty description space remains

#### Scenario: A payment without a QR is opened
- **WHEN** a received, cash, voided or inactive-shop payment is opened
- **THEN** the amount and description come first, followed by the status, payment method and reference

#### Scenario: Actions stay reachable
- **WHEN** a pending payment is shown
- **THEN** Mark as received, Edit amount and Void remain available after the QR code, and the page does not scroll sideways at 320 px with Extra large text
