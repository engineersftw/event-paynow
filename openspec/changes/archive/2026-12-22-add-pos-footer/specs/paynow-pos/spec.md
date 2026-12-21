## ADDED Requirements

### Requirement: Every POS page ends with an attribution footer

Every page the POS serves, signed in or not, including error pages, SHALL end with a footer that credits Michael Cheng, Claude Code AI and ChatGPT Codex as the builders and links to the project's open-source repository. Michael Cheng SHALL link to his profile page and Open Source SHALL link to the repository, each opening in a new browsing context without access to the opener. The footer SHALL use the POS language, SHALL keep names and links the same in every language, SHALL follow the text size setting, and SHALL stay readable at 320 px without horizontal scrolling. In-place navigation SHALL NOT remove, duplicate or reload the footer.

#### Scenario: A signed-out visitor opens the POS
- **WHEN** a visitor opens the sign-in page
- **THEN** the page ends with the footer naming Michael Cheng, Claude Code AI and ChatGPT Codex, and linking Open Source to the repository

#### Scenario: A signed-in shopkeeper uses any page
- **WHEN** a shopkeeper opens checkout, a payment, reports, Store settings, the shop list, an invitation, the profile page or an error page
- **THEN** each page ends with the same footer

#### Scenario: The language is Simplified Chinese
- **WHEN** the POS language is Simplified Chinese
- **THEN** the footer wording is in Chinese while the names and links are unchanged

#### Scenario: The page is narrow with large text
- **WHEN** a page is shown at 320 px wide with Extra large text
- **THEN** the footer wraps without causing horizontal scrolling and does not overlap other content

#### Scenario: A shopkeeper navigates in place
- **WHEN** a shopkeeper opens a recent payment or starts a new sale without a full page load
- **THEN** exactly one footer remains at the end of the page and the payment content is replaced above it

#### Scenario: A link is opened
- **WHEN** a person opens either footer link
- **THEN** it opens in a new tab and the POS page stays as it was
