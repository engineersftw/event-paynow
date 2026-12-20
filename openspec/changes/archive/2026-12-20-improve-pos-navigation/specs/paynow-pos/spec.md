## ADDED Requirements

### Requirement: Language is chosen from a compact dropdown

The POS SHALL present the language choice as one dropdown at the top right of every page, signed in or not, with a globe icon and a short label of the current language: `EN` for English and `中` for Simplified Chinese. The options SHALL be named in their own language (English, 简体中文). The dropdown SHALL be operable by keyboard and have an accessible name in the selected language.

#### Scenario: The shopkeeper opens the dropdown
- **WHEN** a shopkeeper opens the language dropdown on a phone-width screen
- **THEN** it lists English and 简体中文 with the current one marked, and the header shows only the globe and `EN` or `中` while it is closed

#### Scenario: The shopkeeper changes language
- **WHEN** a shopkeeper selects the other language
- **THEN** the POS reloads the same page in that language, as the existing language rules require

### Requirement: Store settings list the shop's shopkeepers

When shared shops are enabled, Store settings SHALL list every member of the shop with their Google name and email (or "Shopkeeper" until that account signs in again) and the date they joined, mark the current user, and offer the invite link action. The header SHALL no longer carry an "Invite a shopkeeper" link.

#### Scenario: A member views shopkeepers
- **WHEN** a member opens Store settings
- **THEN** the page shows the shop's members with name, email and join date, marks the current user as "You", and offers "Invite a shopkeeper"

### Requirement: Shop members can remove shopkeepers and leave

Any member SHALL be able to remove another member, and to leave the shop themselves, after a confirmation step bound to the shop shown when the form was rendered. The last remaining member SHALL NOT be removable and SHALL NOT be able to leave. The change SHALL take effect at once, and payment history SHALL be kept.

#### Scenario: A member removes another member
- **WHEN** a member confirms removal of another member
- **THEN** that person no longer sees the shop in their switcher and cannot open its checkout, settings or payments, even from a session where it was active
- **AND** payments they recorded as received keep their history

#### Scenario: A member leaves
- **WHEN** a member with other members in the shop confirms Leave
- **THEN** they lose access to the shop and land on their next shop, the shop choice or shop creation

#### Scenario: The last member
- **WHEN** only one member remains
- **THEN** Remove and Leave are not offered, and a forged request to remove or leave is refused without changing membership

#### Scenario: The shop changed in another tab
- **WHEN** a removal is submitted after the active shop changed
- **THEN** the POS reports that the shop changed and does not remove anyone

## MODIFIED Requirements

### Requirement: Users choose an active shop

The POS SHALL offer a switcher listing only shops the signed-in user belongs to, show the active shop, and remember the selection for the signed-in session. The active shop name SHALL be plain text, and a separate control with an icon and the label "Switch shop" SHALL lead to the shop list. The shop list SHALL show each shop as a full-width button with clear spacing between buttons, marking the active shop. Checkout, its recent payments, and shop settings SHALL operate in that shop. Payment and settings submissions SHALL stay bound to the shop shown when the form was rendered.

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
- **THEN** the shop name is not a link and a separate "Switch shop" control with an icon opens the shop list
- **AND** each shop in the list can be tapped as a button at least 44 px high

### Requirement: Shop members can invite another user

Any shop member SHALL be able to generate a one-time invite link for that shop that expires after 24 hours, from Store settings. The recipient SHALL sign in with Google and explicitly accept the invitation. Acceptance SHALL grant the same permissions as existing members, including editing shop settings, operating payments, inviting others, and managing shopkeepers.

#### Scenario: A new member accepts
- **WHEN** a signed-in user opens a valid invitation and accepts after seeing the shop name
- **THEN** the shop appears in their switcher and the user can operate it with the same permissions as the member who created the link

#### Scenario: The recipient starts signed out
- **WHEN** a signed-out recipient opens the invitation and completes Google sign-in
- **THEN** the POS returns them to the invitation confirmation without consuming it during sign-in

#### Scenario: A link is opened, reused, or expired
- **WHEN** a link is opened without acceptance, or acceptance is attempted after the link expired or was redeemed
- **THEN** opening alone leaves the invitation available until expiry, and expired or redeemed links grant no access and show a localized unavailable message

#### Scenario: The same link is accepted concurrently
- **WHEN** two different signed-in accounts attempt to accept one valid link at the same time
- **THEN** at most one account gains membership from that link

#### Scenario: An existing member opens the invitation
- **WHEN** an existing member opens a valid invitation for their shop
- **THEN** the POS offers access to the shop without consuming the link or creating another membership

#### Scenario: A member creates a link
- **WHEN** a member uses "Invite a shopkeeper" in Store settings
- **THEN** the POS shows the one-time link on the Store settings page for that shop
