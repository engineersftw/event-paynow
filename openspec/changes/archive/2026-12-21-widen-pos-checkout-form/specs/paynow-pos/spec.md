# Spec Delta

## ADDED Requirements

### Requirement: Checkout uses the full content width

Signed-in checkout SHALL give the sale card the full width of the checkout content area. Wider layouts SHALL put the amount and description in one column, and the payment method and submit button in a second column. Narrow layouts SHALL stack those groups. When present, Recent payments SHALL appear below the sale card and use the same content width.

#### Scenario: A shopkeeper uses a tablet or desktop
- **WHEN** checkout opens at 768 CSS pixels wide or wider with Standard text
- **THEN** the sale card fills the available content width and the form groups appear side by side
- **AND** Recent payments starts below the sale card and aligns with both of its edges

#### Scenario: The layout has limited space
- **WHEN** checkout opens at 320 CSS pixels wide with Extra large text
- **THEN** the amount, description, payment method and submit button are reachable in that order without horizontal scrolling
- **AND** Recent payments follows the sale card

## MODIFIED Requirements

### Requirement: Checkout uses compact spacing above the sale form

Checkout SHALL place the sale card within 1 rem of the expanded header. Collapsing the header SHALL reclaim its space without obscuring the sale card or Recent payments or introducing horizontal page scrolling.

#### Scenario: A tablet is used in landscape
- **WHEN** checkout opens at 1024 by 600 CSS pixels with Standard text
- **THEN** the gap between the header and the sale card is at most 16 CSS pixels
- **AND** hiding the header moves the amount field higher while leaving Show header reachable

#### Scenario: The viewport is narrow
- **WHEN** checkout is viewed at 320 CSS pixels wide with Extra large text
- **THEN** both toggle states keep the sale form and toggle reachable without sideways page scrolling
