## ADDED Requirements

### Requirement: Every web page carries a trademark disclaimer

Every Event web page, including the public landing page and the Split landing page, SHALL show in the shared footer a disclaimer stating that PayNow is a registered trademark of ABS and that this is an independent open-source project, not affiliated with or endorsed by ABS or any bank. The disclaimer SHALL be plain text, add no request on load, and wrap without horizontal scrolling at 320 px.

#### Scenario: A visitor opens the landing page
- **WHEN** a visitor opens the site root or the Split landing page
- **THEN** the footer includes the trademark disclaimer

#### Scenario: An organiser or payer opens an event page
- **WHEN** someone opens the event admin page or the payer page
- **THEN** the same footer, including the disclaimer, ends the page
