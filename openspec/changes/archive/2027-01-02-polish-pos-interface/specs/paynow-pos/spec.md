## ADDED Requirements

### Requirement: The interface uses one shipped typeface and one design scale

The POS SHALL serve its interface font from its own address, with long-lived caching, and SHALL allow fonts only from its own origin in the page policy. Text SHALL use only the weights 400, 500 and 600. Margins, paddings and gaps SHALL be multiples of 4 px at the standard text size, and corners SHALL come from one scale of 8, 12, 16 and 24 px. Amounts and other figures SHALL use tabular numbers. The header navigation SHALL be plain text with the current page marked, not underlined links. These changes SHALL NOT change any text, colour role, feature or section order, and pages SHALL stay usable at 320 px with Extra large text in every supported language.

#### Scenario: The font is served by the POS
- **WHEN** a browser loads any POS page
- **THEN** the page policy allows fonts only from the POS itself, the font file is served from the POS address with a one-year immutable cache, and no request goes to another host

#### Scenario: Other scripts fall back
- **WHEN** text needs characters the shipped font lacks, such as Chinese or Tamil
- **THEN** the browser uses a system font for those characters and nothing breaks

#### Scenario: The Reports table fits at desktop width
- **WHEN** a member opens Reports at a desktop width
- **THEN** every column is visible without the table being cut off, and narrower screens scroll the table horizontally

### Requirement: The landing page shows a sample payment

The public landing page SHALL show a sample payment card with an amount and a QR code in its introduction. The QR SHALL encode no payment destination, so scanning it pays nobody, and the card SHALL be described to assistive technology as a sample. The card SHALL stay within the page width at 320 px and at Extra large text.

#### Scenario: A visitor opens the landing page
- **WHEN** a visitor opens the landing page
- **THEN** a sample payment card with an amount and a QR is shown beside the sign-in button, and scanning the QR gives no payable PayNow destination
