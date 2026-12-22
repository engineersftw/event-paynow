## ADDED Requirements

### Requirement: The invite link can be copied with one tap

When Store settings shows a freshly created invite link, it SHALL also show a Copy button that places the full link on the clipboard and confirms with a short localized message announced to assistive technology. If the browser refuses the copy, the POS SHALL select the link text and tell the shopkeeper to copy it manually. The button SHALL appear only when scripting is available, and the link text SHALL stay visible and selectable either way. The link SHALL NOT be sent to any server, logged, or stored by the copy action. The button and messages SHALL be localized in every supported language and SHALL stay usable at 320 px with Extra large text.

#### Scenario: A shopkeeper copies the link
- **WHEN** a shopkeeper creates an invite link and taps Copy
- **THEN** the clipboard holds the full link and the button area shows a localized "Copied" confirmation

#### Scenario: The browser refuses the copy
- **WHEN** the clipboard write is refused or unavailable
- **THEN** the link text is selected and a localized message asks the shopkeeper to copy it manually

#### Scenario: Scripting is unavailable
- **WHEN** the page is shown without scripting
- **THEN** no Copy button is shown and the read-only link box works as before

#### Scenario: The page is narrow with large text
- **WHEN** the link and button are shown at 320 px wide with Extra large text
- **THEN** both fit without horizontal scrolling or overlap
