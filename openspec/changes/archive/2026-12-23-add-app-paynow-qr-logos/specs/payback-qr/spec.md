## MODIFIED Requirements

### Requirement: Payback QR images use the same logo and text style

The system SHALL render payback QR images in Telegram and on the web with the same app-supplied PayNow logo in the centre and the same smooth text font as payment QR images, with the same scannability requirement.

#### Scenario: Payback image

- **WHEN** a payback QR image is generated with its detail lines
- **THEN** it shows the PayNow logo in the centre and the lines in the smooth font, and decodes to the payback payload

#### Scenario: An admin opens a payback QR on the web
- **WHEN** an admin opens the image for a pending payback in the web app
- **THEN** the image shows the same centered PayNow mark and detail text as the corresponding Telegram image
