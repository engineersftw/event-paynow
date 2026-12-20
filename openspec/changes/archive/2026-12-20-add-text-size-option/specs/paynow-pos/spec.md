## ADDED Requirements

### Requirement: Shopkeepers can enlarge the POS text

The POS SHALL offer a keyboard-accessible text size control on every page, before and after sign-in, with three choices: Standard, Large (125%) and Extra large (150%). The chosen size SHALL scale all text and text-sized spacing together, and the page SHALL stay usable without sideways page scrolling on a 320 px wide screen at every size. Standard SHALL follow the browser's own font-size setting and apply when no valid choice is saved.

#### Scenario: First visit without a saved size
- **WHEN** a shopkeeper opens the POS without a saved text size or with an unsupported value
- **THEN** the POS shows Standard text and marks Standard as the current choice

#### Scenario: The shopkeeper picks a larger size
- **WHEN** a shopkeeper selects Extra large on any page
- **THEN** the same page reloads with all its text at 150%, with checkout, payment details, reports and settings still usable
- **AND** the control shows Extra large as current

#### Scenario: The size does not change payments
- **WHEN** a shopkeeper changes the text size while viewing a pending payment
- **THEN** the POS shows the same amount, reference and QR, with the QR unchanged in size, and applies no payment action

#### Scenario: A narrow screen at the largest size
- **WHEN** a shopkeeper uses Extra large text on a 320 px wide screen
- **THEN** the header, forms and buttons stay readable and reachable without sideways scrolling of the page

### Requirement: The text size is remembered in the browser

The POS SHALL remember the chosen text size in the same browser across reloads, return visits, and sign-out and sign-in. It SHALL NOT store the choice on the server or against an account.

#### Scenario: The size is remembered
- **WHEN** a shopkeeper who chose Large signs out, signs in again, or reopens the site in the same browser
- **THEN** the POS shows Large text from the first page, including the sign-in page

#### Scenario: Another browser
- **WHEN** the same shopkeeper signs in from a different browser
- **THEN** that browser shows Standard text until a size is chosen there
