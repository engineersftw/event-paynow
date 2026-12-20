# PayNow POS navigation and profile

## ADDED Requirements

### Requirement: Shopkeepers can view their profile and sign out

The POS SHALL show an icon link with a localized Profile label in the signed-in header. The link SHALL open the private, non-cacheable `/profile` page for the current account. Account identity and Sign out SHALL appear in the profile content, outside the shared header. Sign out SHALL use smaller text than the displayed account name and remain operable by pointer and keyboard.

#### Scenario: A shopkeeper checks who is signed in
- **WHEN** a signed-in shopkeeper opens Profile, including before selecting or setting up a shop
- **THEN** the page displays their own Google display name as plain text

#### Scenario: Profile information is incomplete
- **WHEN** the signed-in account has no stored display name, or has neither a stored name nor email
- **THEN** the profile displays the email if present or the localized Shopkeeper label

#### Scenario: A signed-out visitor requests the profile
- **WHEN** a visitor without a valid session requests `/profile`
- **THEN** the POS offers sign-in without exposing any account identity or sign-out control
- **AND** Profile is absent from the signed-out header

#### Scenario: The shopkeeper signs out from Profile
- **WHEN** a shopkeeper activates Sign out from Profile
- **THEN** their session ends and the POS returns to the public landing page

#### Scenario: A shopkeeper adjusts profile preferences
- **WHEN** a shopkeeper changes the language or text size while viewing Profile
- **THEN** the POS keeps them on Profile and applies the selected preference

#### Scenario: The profile is viewed with extra large text
- **WHEN** a shopkeeper with a long account name views Profile at 320 px with Extra large text
- **THEN** the name and Sign out remain readable and reachable without sideways page scrolling

## MODIFIED Requirements

### Requirement: The POS header uses one row in landscape

In landscape orientation, the POS SHALL align the logo, shop name, navigation links, shop dropdown, Profile link, text size and language controls on one row whenever those items are present. At widths where the row cannot fit, overflow SHALL be reachable within the header by touch and keyboard. The page SHALL fit the viewport horizontally.

#### Scenario: A shopkeeper rotates the device
- **WHEN** a shopkeeper rotates from portrait to landscape on an authenticated page
- **THEN** the header items align on one row and continue to provide their usual navigation and actions

#### Scenario: Long labels exceed the available width in landscape
- **WHEN** a shopkeeper opens a narrow landscape viewport with Extra large text and long shop names
- **THEN** the header remains on one row, all links and controls can be reached, and the shop and preference dropdowns open without clipping

### Requirement: Users choose an active shop

The POS SHALL offer a switcher listing only shops the signed-in user belongs to, show the active shop, and remember the selection for the signed-in session. The active shop name SHALL be larger than the adjacent navigation links and link to the active shop's checkout. With shared shops enabled, the header SHALL offer an icon-only shop dropdown with a localized Switch shop tooltip and accessible name. The full shop list SHALL show each shop as a full-width button with clear spacing between buttons, marking the active shop. Checkout, its recent payments, and shop settings SHALL operate in that shop. Payment and settings submissions SHALL stay bound to the shop shown when the form was rendered.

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
- **THEN** it lists their shops, marks the active one when present, and ends with an All shops link to `/shops`
- **AND** each shop on the full shop list can be tapped as a button at least 44 px high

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

## REMOVED Requirements

### Requirement: The header identifies the signed-in account

**Reason**: Profile now owns the account identity and sign-out action.
**Migration**: Use the header's Profile link to view the signed-in name or sign out.
