# PayNow POS shop management

## ADDED Requirements

### Requirement: Shopkeepers can reset a shop's sales

With shared shops enabled, Store settings SHALL offer Reset sales for the active shop. Activating it SHALL open a confirmation page that states the action is permanent and cannot be undone, and SHALL delete nothing until the shopkeeper submits the shop's exact name there. A confirmed reset SHALL delete every payment of that shop, of any status and method, and SHALL keep the shop, its PayNow destination, its shopkeepers and other shops' payments. Afterwards recent payments, reports and CSV exports for the shop SHALL be empty.

#### Scenario: The shopkeeper resets the sales
- **WHEN** a shopkeeper opens Reset sales, types the shop's exact name and confirms
- **THEN** all payments of that shop are deleted and checkout shows no recent payments
- **AND** the shop's settings, shopkeepers and other shops' payments are unchanged

#### Scenario: The confirmation is missing or wrong
- **WHEN** the shopkeeper submits an empty or different name, or opens the confirmation page and leaves
- **THEN** no payment is deleted and the page explains what to enter

#### Scenario: The shop changed after the confirmation page opened
- **WHEN** the active shop or the shopkeeper's membership changed before the confirmation is submitted
- **THEN** the POS reports that the shop changed and deletes nothing

#### Scenario: A reset is requested without being signed in or as a non-member
- **WHEN** a visitor, or a user who is not a member of the shop, submits a reset
- **THEN** it is refused and no payment is deleted

### Requirement: Shopkeepers can deactivate and reactivate a shop

With shared shops enabled, Store settings SHALL offer Deactivate shop for an active shop and Reactivate shop for an inactive one. Shops SHALL be active by default, including existing shops. An inactive shop SHALL be left out of the header shop dropdown, SHALL stay listed on `/shops` marked Inactive, and SHALL be selectable there. While inactive, the shop SHALL remain readable (checkout page, recent payments, payment details, reports, CSV, Store settings and shopkeepers) and its name, destination and shopkeepers SHALL remain editable, but the POS SHALL refuse to create, edit, receive or void any payment in it.

#### Scenario: The shopkeeper deactivates a shop
- **WHEN** a shopkeeper activates Deactivate shop in Store settings
- **THEN** the shop is marked inactive and no longer appears in the header dropdown
- **AND** it still appears on `/shops` marked Inactive

#### Scenario: The shopkeeper explores an inactive shop
- **WHEN** a shopkeeper selects an inactive shop on `/shops`
- **THEN** checkout shows that the shop is inactive without the sale form, and recent payments, payment details, reports and Store settings remain viewable

#### Scenario: A transaction is attempted in an inactive shop
- **WHEN** a payment, cash sale, amount edit, receipt or void is submitted for an inactive shop, including from a form rendered before it was deactivated
- **THEN** the POS refuses it with a message that the shop is inactive and changes nothing

#### Scenario: The shopkeeper reactivates a shop
- **WHEN** a shopkeeper activates Reactivate shop in Store settings of an inactive shop
- **THEN** checkout accepts transactions again and the shop returns to the header dropdown

#### Scenario: Existing shops after migration
- **WHEN** the migration runs on a database with shops
- **THEN** every existing shop is active

## MODIFIED Requirements

### Requirement: Users choose an active shop

The POS SHALL offer a switcher listing only shops the signed-in user belongs to, show the active shop, and remember the selection for the signed-in session. The active shop name SHALL be larger than the adjacent navigation links and link to the active shop's checkout. With shared shops enabled, the header SHALL offer an icon-only shop dropdown with a localized Switch shop tooltip and accessible name, listing only active shops. The full shop list SHALL show every shop of the user, including inactive ones marked Inactive, as a full-width button with clear spacing between buttons, marking the active shop. Checkout, its recent payments, and shop settings SHALL operate in that shop. Payment and settings submissions SHALL stay bound to the shop shown when the form was rendered.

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
- **WHEN** a shopkeeper opens the header dropdown by touch, pointer or keyboard
- **THEN** it lists their active shops, marks the active one when present, and ends with an All shops link to `/shops`
- **AND** each shop on the full shop list, active or inactive, can be tapped as a button at least 44 px high

#### Scenario: The shopkeeper selects a different shop directly
- **WHEN** a shopkeeper selects another shop from the dropdown
- **THEN** that shop becomes active for their session and its checkout opens
- **AND** a selection submitted after membership is revoked is rejected without changing the active shop

#### Scenario: The shopkeeper returns to checkout
- **WHEN** a shopkeeper activates the active shop's name from a payment detail, report or settings
- **THEN** the POS opens checkout at the home URL for the active shop without submitting a transaction

#### Scenario: The shop dropdown is unavailable
- **WHEN** a visitor is signed out or shared shops are disabled
- **THEN** the header omits the shop dropdown

#### Scenario: The shop menu is opened on a narrow screen
- **WHEN** a shopkeeper opens the menu at 320 px with Extra large text or with more entries than fit on screen
- **THEN** shop names remain readable and the choices and final link can be reached without sideways page scrolling
