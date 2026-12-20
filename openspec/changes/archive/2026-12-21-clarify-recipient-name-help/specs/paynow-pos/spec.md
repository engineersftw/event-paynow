# PayNow POS recipient name guidance

## MODIFIED Requirements

### Requirement: Shops have a name shown to payers

Each shop SHALL have a recipient name, shown to payers, entered by a shopkeeper in Store settings and when a shop is created. The field SHALL be required, between 1 and 80 characters after trimming, and SHALL accept the same text in any language the POS supports. It SHALL be separate from the shop's display name. The field SHALL carry localized help text that asks for the name the bank has on record for the shop's PayNow number or UEN, and explains that payers compare it with their banking app, which hides some letters of an individual's name. Saving settings or creating a shop without it SHALL be refused with the entered values kept.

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

#### Scenario: The shopkeeper reads the guidance
- **WHEN** a shopkeeper opens Store settings or shop creation in English or Simplified Chinese
- **THEN** the help text under the field asks for the bank-registered name and says payers' banking apps may hide some letters of an individual's name
- **AND** the help text is linked to the field for assistive technology

#### Scenario: The help text is read on a small screen with large text
- **WHEN** the form is shown at 320 px with Extra large text
- **THEN** the help text wraps and the page does not scroll sideways
