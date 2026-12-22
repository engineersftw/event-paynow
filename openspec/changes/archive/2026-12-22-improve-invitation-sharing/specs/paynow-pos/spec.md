## MODIFIED Requirements

### Requirement: The invite link can be copied with one tap

When a shopkeeper creates an invite link, the POS SHALL show it on its own page with the link text, a Copy button and a link back to Store settings, instead of placing it inside the Store settings page. The Copy button SHALL place the full link on the clipboard and confirm with a short localized message announced to assistive technology. If the browser refuses the copy, the POS SHALL select the link text and tell the shopkeeper to copy it manually. The button SHALL appear only when scripting is available, and the link text SHALL stay visible and selectable either way. The page SHALL say that the link is shown only once, works once and expires after 24 hours. The link SHALL NOT be sent to any server, logged, or stored by the copy action. The button and messages SHALL be localized in every supported language and SHALL stay usable at 320 px with Extra large text.

#### Scenario: A shopkeeper creates a link
- **WHEN** a shopkeeper uses "Create invite link" in Store settings
- **THEN** the POS shows a page with the new link, a Copy button and a link back to Store settings, without scrolling to find it

#### Scenario: A shopkeeper copies the link
- **WHEN** the shopkeeper taps Copy
- **THEN** the clipboard holds the full link and a localized "Copied" confirmation appears

#### Scenario: The browser refuses the copy
- **WHEN** the clipboard write is refused or unavailable
- **THEN** the link text is selected and a localized message asks the shopkeeper to copy it manually

#### Scenario: Scripting is unavailable
- **WHEN** the page is shown without scripting
- **THEN** no Copy button is shown and the read-only link box works as before

#### Scenario: The page is narrow with large text
- **WHEN** the link page is shown at 320 px wide with Extra large text
- **THEN** the link and buttons fit without horizontal scrolling or overlap

## ADDED Requirements

### Requirement: Invite links show a preview in chat apps

The invite link address SHALL answer a request that carries a well-formed token with a normal page that includes Open Graph and Twitter card tags: the PayNow POS name, a generic invitation title and description in the page language, and the existing social preview image. The preview SHALL NOT include the shop name, the token or any shop detail, and SHALL NOT use or consume the invitation. The same response SHALL store the token for the browser and continue to the invitation page without requiring a tap, and SHALL carry a visible link to continue when the browser does not follow automatically. A request without a well-formed token SHALL keep the existing behaviour.

#### Scenario: A chat app previews the link
- **WHEN** a crawler requests an invite link without cookies
- **THEN** it receives a successful page whose Open Graph title, description and image describe a PayNow POS invitation, with no shop name and no token

#### Scenario: A shopkeeper opens the link
- **WHEN** a browser opens a valid invite link
- **THEN** the token is stored and the browser continues to the invitation page, where nothing is used until the recipient accepts

#### Scenario: The preview does not use the invitation
- **WHEN** a crawler requests the link any number of times
- **THEN** the invitation stays available until a signed-in recipient accepts it or it expires
