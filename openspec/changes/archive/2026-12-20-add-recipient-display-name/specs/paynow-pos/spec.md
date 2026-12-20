# PayNow POS recipient name

## ADDED Requirements

### Requirement: Shops have a name shown to payers

Each shop SHALL have a recipient name, shown to payers, entered by a shopkeeper in Store settings and when a shop is created. The field SHALL be required, between 1 and 80 characters after trimming, and SHALL accept the same text in any language the POS supports. It SHALL be separate from the shop's display name. Saving settings or creating a shop without it SHALL be refused with the entered values kept.

#### Scenario: A shopkeeper creates a shop
- **WHEN** a shopkeeper submits shop settings with a valid recipient name
- **THEN** the shop is created with that name

#### Scenario: The recipient name is missing or too long
- **WHEN** a shopkeeper submits settings with an empty, blank or over-length recipient name
- **THEN** the POS shows an error, saves nothing, and keeps what was entered

#### Scenario: A shop created before this change has no recipient name
- **WHEN** a shopkeeper opens checkout for a shop without a recipient name
- **THEN** checkout still accepts sales and shows a notice that links to Store settings
- **AND** the next settings save requires the name

### Requirement: The payment page shows the recipient name below the QR

A pending PayNow payment page SHALL show the recipient name saved on the payment directly below the QR code, with a localized note asking the payer to check they are paying the correct recipient before paying. The name SHALL be recorded on the payment when it is issued and SHALL NOT change when the shop's name is edited later. The name SHALL be escaped wherever it is rendered. A payment issued without a recipient name SHALL show neither the name nor the note.

#### Scenario: A payer is shown the recipient
- **WHEN** a shopkeeper opens a pending PayNow payment for a shop with a recipient name
- **THEN** the name appears below the QR code with a note to check the recipient before paying

#### Scenario: The name is edited after the QR was issued
- **WHEN** a shopkeeper changes the recipient name after issuing a payment
- **THEN** the earlier payment still shows the name it was issued with and new payments show the new name

#### Scenario: The name contains markup
- **WHEN** the recipient name includes characters such as `<` or `&`
- **THEN** the page shows them as text

#### Scenario: A legacy payment or shop has no recipient name
- **WHEN** a pending payment has no recorded recipient name
- **THEN** the page shows the QR as before without the name or the note

#### Scenario: The page is viewed on a small screen with large text
- **WHEN** a payment with a long recipient name is shown at 320 px with Extra large text
- **THEN** the name wraps, stays below the QR, and the page does not scroll sideways
