## MODIFIED Requirements

### Requirement: The pending PayNow payment page draws its QR as inline SVG

The page for a pending PayNow payment SHALL draw the QR as an inline vector image carrying the same payload, error correction, quiet zone and app-supplied PayNow logo as the downloadable QR image. The image SHALL have an accessible name that states the amount to pay. The page SHALL NOT embed the QR as a base64 raster image and SHALL NOT need a policy exception to display it. The QR image address for a payment SHALL keep working for members of the shop.

#### Scenario: A pending PayNow payment is shown
- **WHEN** a member opens a pending PayNow payment
- **THEN** the page contains an inline vector QR and no base64 raster image
- **AND** a QR reader decodes it to the configured PayNow destination, the fixed amount and the payment's reference

#### Scenario: The QR stays readable at small widths and large text
- **WHEN** the page is shown at 320 px wide with Extra large text
- **THEN** the QR keeps its square shape, does not overflow the page and still decodes

#### Scenario: A payment is no longer active
- **WHEN** the payment is received, voided or paid in cash
- **THEN** the page shows no QR

#### Scenario: The QR cannot be drawn
- **WHEN** drawing the QR fails
- **THEN** the page still shows the payment with edit and void available and logs a generic server message without the payload

#### Scenario: The member downloads the payment QR
- **WHEN** a member views and downloads the QR for the same pending payment
- **THEN** the inline SVG and downloaded PNG show the same centered PayNow mark and decode to the same destination, amount and reference
