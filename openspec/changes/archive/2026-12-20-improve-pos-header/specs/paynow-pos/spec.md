# POS Header

## ADDED Requirements

### Requirement: The header identifies the signed-in account

The POS SHALL display the current account's Google display name in the top-right header, followed by Sign out. The label SHALL fall back to the account's email and then to the localized Shopkeeper label. The header SHALL show account identity and Sign out only while signed in, and render the identity as plain text.

#### Scenario: A shopkeeper checks who is signed in
- **WHEN** a shopkeeper opens checkout, a payment detail, Reports, settings, or shop selection
- **THEN** the header displays their own account identity next to Sign out, regardless of the selected shop

#### Scenario: Profile information is incomplete
- **WHEN** the signed-in account has no stored display name, or has neither a stored name nor email
- **THEN** the header displays the email if present or the localized Shopkeeper label

#### Scenario: The shopkeeper signs out from the header
- **WHEN** a shopkeeper activates Sign out using a pointer or keyboard
- **THEN** their session ends and the POS returns to the public landing page without the identity or sign-out controls

#### Scenario: Header labels are long at the largest text size
- **WHEN** a shopkeeper views the POS at 320 px width with Extra large text and long account and shop names
- **THEN** the names, Sign out, checkout link, text size control and language control remain readable and reachable without horizontal page scrolling

### Requirement: The POS header uses one row in landscape

In landscape orientation, the POS SHALL place the logo, shop name, navigation links, account identity, Sign out, and text size and language controls on one row whenever those items are present. At widths where the row cannot fit, overflow SHALL be reachable within the header by touch and keyboard. The page SHALL fit the viewport horizontally.

#### Scenario: A shopkeeper rotates the device
- **WHEN** a shopkeeper rotates from portrait to landscape on an authenticated page
- **THEN** the header items align on one row and continue to provide their usual navigation and actions

#### Scenario: Long labels exceed the available width in landscape
- **WHEN** a shopkeeper opens a narrow landscape viewport with Extra large text and long account or shop labels
- **THEN** the header remains on one row, all links and controls can be reached, and the preference menus stay usable

## MODIFIED Requirements

### Requirement: Users choose an active shop

The POS SHALL offer a switcher listing only shops the signed-in user belongs to, show the active shop, and remember the selection for the signed-in session. The active shop name SHALL be larger than the adjacent navigation links and link to the active shop's checkout. A separate control with an icon and the label "Switch shop" SHALL lead to the shop list. The shop list SHALL show each shop as a full-width button with clear spacing between buttons, marking the active shop. Checkout, its recent payments, and shop settings SHALL operate in that shop. Payment and settings submissions SHALL stay bound to the shop shown when the form was rendered.

#### Scenario: A user has several shops
- **WHEN** a user signs in with several shops and no active selection
- **THEN** the POS offers a shop choice before showing checkout
- **AND** switching shops and refreshing show the selected shop's settings and recent payments

#### Scenario: A user has one shop or no shops
- **WHEN** a signed-in user has no active selection
- **THEN** the POS opens their sole shop if there is one, or offers shop creation if they have none

#### Scenario: A form is submitted after the active shop changes
- **WHEN** a shopkeeper switches shops in one tab and submits an old checkout or payment action in another tab
- **THEN** the POS reports that the shop changed without applying the submission to either shop

#### Scenario: A sale is made after switching shops
- **WHEN** a shopkeeper switches to another shop and generates a QR from its checkout
- **THEN** the QR uses that shop's PayNow destination and the sale appears only in that shop's history

#### Scenario: The shopkeeper wants another shop
- **WHEN** a shopkeeper looks at the header on checkout
- **THEN** the larger shop name links to checkout, and the separate "Switch shop" control with an icon opens the shop list
- **AND** each shop in the list can be tapped as a button at least 44 px high

#### Scenario: The shopkeeper returns to checkout
- **WHEN** a shopkeeper activates the active shop's name from a payment detail, report or settings
- **THEN** the POS opens checkout at the home URL for the active shop without submitting a transaction

### Requirement: Shopkeepers can record cash received at checkout

Checkout SHALL offer PayNow and Cash as a keyboard-accessible radio group with PayNow selected for a new sale. One submit button SHALL show the action for the selected method. A shop SHALL complete the existing PayNow destination setup before using either method. Submitting Cash SHALL save one confirmed sale with its amount, optional description, reference, confirmation time and acting shopkeeper. Cash SHALL carry no PayNow payload or QR.

#### Scenario: A new checkout defaults to PayNow
- **WHEN** a shopkeeper opens a fresh checkout
- **THEN** PayNow is selected and the single submit button says Generate PayNow QR
- **AND** submitting a valid amount creates a pending PayNow sale and displays its QR

#### Scenario: A shopkeeper switches the selected method
- **WHEN** the shopkeeper selects Cash, then switches back to PayNow using the toggle
- **THEN** the button reads Record cash received for Cash and Generate PayNow QR for PayNow
- **AND** changing the selection preserves the entered amount and description and creates no sale until submission

#### Scenario: A shopkeeper records physical cash received
- **WHEN** a shopkeeper selects Cash, enters SGD 12.50 and activates Record cash received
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
- **AND** a checkout redisplayed for an invalid amount or description retains Cash and the entered values

#### Scenario: The checkout submission has an invalid payment selection
- **WHEN** the payment method is missing, unsupported or repeated in a submission from the toggle form
- **THEN** the POS returns a validation error and records no sale

#### Scenario: Someone requests a QR for a confirmed Cash sale
- **WHEN** a shop member requests the Cash sale's QR image URL directly
- **THEN** the POS returns no QR image
