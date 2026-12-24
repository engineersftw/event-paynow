## ADDED Requirements

### Requirement: The payment photo is shown below the tags

When a payment has a photo, the payment page SHALL show it directly below the block that holds the status, payment method, reference and tags, and SHALL NOT show it between the amount and the PayNow QR. This order SHALL hold for pending, received and voided payments, and the page SHALL stay usable at 320 px with Extra large text.

#### Scenario: A pending PayNow payment has a photo
- **WHEN** a member opens a pending PayNow payment that has a photo
- **THEN** the amount, description, QR and Mark as received button appear first, followed by the status, reference and tags, and then the photo

#### Scenario: A received or voided payment has a photo
- **WHEN** a member opens a received or voided payment that has a photo
- **THEN** the photo appears directly after the tags, before who created, received or voided the sale

#### Scenario: The page is narrow with large text
- **WHEN** the photo is shown at 320 px wide with Extra large text
- **THEN** it fits the page width without horizontal scrolling
