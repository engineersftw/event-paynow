## ADDED Requirements

### Requirement: Every POS page carries a trademark disclaimer

Every page the POS serves, signed in or not, including error pages, SHALL show in its footer a disclaimer stating that PayNow is a registered trademark of ABS and that this is an independent open-source project, not affiliated with or endorsed by ABS or any bank. The disclaimer SHALL appear in the POS language, SHALL follow the text size setting, and SHALL stay readable at 320 px with Extra large text without horizontal scrolling or overlap. In-place navigation SHALL NOT remove or duplicate it.

#### Scenario: A visitor opens any POS page
- **WHEN** a visitor or shopkeeper opens the landing, sign-in, checkout, payment, report, Store settings, invitation, profile or an error page
- **THEN** the page footer includes the trademark disclaimer once

#### Scenario: The language is not English
- **WHEN** the POS language is Simplified Chinese, Malay or Tamil
- **THEN** the disclaimer is shown in that language, with "PayNow" and "ABS" unchanged

#### Scenario: The page is narrow with large text
- **WHEN** a page is shown at 320 px wide with Extra large text
- **THEN** the disclaimer wraps without horizontal scrolling and does not overlap other content
