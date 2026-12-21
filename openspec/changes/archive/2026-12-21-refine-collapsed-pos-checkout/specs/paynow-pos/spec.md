# Spec Delta

## MODIFIED Requirements

### Requirement: Shopkeepers can collapse the checkout header

Only signed-in checkout SHALL offer a header toggle at every screen size. The POS SHALL start expanded by default and remember the choice in the current browser across sales and reloads. When collapsed, checkout SHALL remove the header bar and show an icon-only Show header control at the top right, keeping the shop name visible. Both states SHALL support touch and keyboard operation with English and Simplified Chinese labels.

#### Scenario: A shopkeeper needs more room while entering a sale
- **WHEN** the shopkeeper activates Hide header with an amount, description and payment method entered
- **THEN** the white header bar and divider disappear without reserving a row, navigation leaves keyboard traversal, and the checkout cards move up
- **AND** the sale inputs, current shop and validation messages are preserved without submitting a sale or navigating away

#### Scenario: The shopkeeper restores navigation
- **WHEN** the shopkeeper activates the floating Show header icon using touch or keyboard
- **THEN** the full navigation, including available shop, Profile, language and text size controls, is usable again and the sale draft is intact

#### Scenario: A shopkeeper starts another sale
- **WHEN** the shopkeeper hides the header and reloads checkout or returns to checkout after a payment
- **THEN** checkout opens collapsed in that browser
- **AND** after Show header is selected, subsequent checkouts open expanded

#### Scenario: A different page or browser is opened
- **WHEN** a browser with a collapsed checkout opens the public home, payment details, reports, settings, shop selection or Profile
- **THEN** that page shows its regular header without the toggle
- **AND** another browser with no preference starts checkout expanded

#### Scenario: The preference cannot be read or saved
- **WHEN** browser storage is unavailable or contains an unsupported value
- **THEN** checkout starts expanded and the shopkeeper can still hide and restore the header on the page

#### Scenario: Collapsed checkout is viewed on a narrow screen
- **WHEN** checkout is collapsed at 320 CSS pixels wide with Extra large text
- **THEN** the icon has a localized accessible name and a touch target at least 44 by 44 CSS pixels
- **AND** the icon stays clear of the shop name, New sale heading and form controls without introducing horizontal scrolling

### Requirement: Checkout uses compact spacing above the sale form

Checkout SHALL place the sale card within 1 rem of the expanded header. The New sale card SHALL use less top and bottom padding than the standard card style while retaining its horizontal padding. Collapsing the header SHALL reclaim its space without obscuring the sale card or Recent payments or introducing horizontal page scrolling.

#### Scenario: A tablet is used in landscape
- **WHEN** checkout opens at 1024 by 600 CSS pixels with Standard text
- **THEN** the gap between the header and the sale card is at most 16 CSS pixels
- **AND** hiding the header moves the amount field higher while leaving Show header reachable

#### Scenario: The viewport is narrow
- **WHEN** checkout is viewed at 320 CSS pixels wide with Extra large text
- **THEN** both toggle states keep the sale form and toggle reachable without sideways page scrolling

#### Scenario: A shopkeeper enters a new sale
- **WHEN** the New sale card is shown with either header state
- **THEN** its top and bottom padding are no more than 1 rem and the form controls remain usable
