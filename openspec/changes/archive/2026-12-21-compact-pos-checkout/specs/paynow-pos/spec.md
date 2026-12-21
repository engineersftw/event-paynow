# Spec Delta

## ADDED Requirements

### Requirement: Shopkeepers can collapse the checkout header

Only signed-in checkout SHALL offer a header toggle at every screen size. The POS SHALL start expanded by default and remember the choice in the current browser across sales and reloads. The collapsed state SHALL keep a compact Show header control and the shop name on the sale card visible. Both states SHALL support touch and keyboard operation with English and Simplified Chinese labels.

#### Scenario: A shopkeeper needs more room while entering a sale
- **WHEN** the shopkeeper activates Hide header with an amount, description and payment method entered
- **THEN** the navigation disappears from view and keyboard traversal, and the checkout cards move up
- **AND** the sale inputs, current shop and validation messages are preserved without submitting a sale or navigating away

#### Scenario: The shopkeeper restores navigation
- **WHEN** the shopkeeper activates Show header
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

### Requirement: Checkout uses compact spacing above the sale form

Checkout SHALL place the sale card within 1 rem of the expanded header and align Recent payments with it when displayed side by side. Collapsing the header SHALL reclaim its space without obscuring the cards or introducing horizontal page scrolling.

#### Scenario: A tablet is used in landscape
- **WHEN** checkout opens at 1024 by 600 CSS pixels with Standard text
- **THEN** the gap between the header and the cards is at most 16 CSS pixels and the card tops align
- **AND** hiding the header moves the amount field higher while leaving Show header reachable

#### Scenario: The viewport is narrow
- **WHEN** checkout is viewed at 320 CSS pixels wide with Extra large text
- **THEN** both toggle states keep the sale form and toggle reachable without sideways page scrolling

## MODIFIED Requirements

### Requirement: The POS header uses one row in landscape

When expanded in landscape orientation, the POS SHALL align the logo, shop name, navigation links, shop dropdown, Profile link, text size and language controls on one row whenever those items are present. At widths where the row cannot fit, overflow SHALL be reachable within the header by touch and keyboard. The page SHALL fit the viewport horizontally.

#### Scenario: A shopkeeper rotates the device
- **WHEN** a shopkeeper rotates from portrait to landscape on an authenticated page with the header expanded
- **THEN** the header items align on one row and continue to provide their usual navigation and actions

#### Scenario: Long labels exceed the available width in landscape
- **WHEN** a shopkeeper opens a narrow landscape viewport with the header expanded, Extra large text and long shop names
- **THEN** the header remains on one row, all links and controls can be reached, and the shop and preference dropdowns open without clipping
