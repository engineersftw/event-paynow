# PayNow POS payment page header and spacing

## ADDED Requirements

### Requirement: The payment page uses compact spacing

The payment page SHALL place its card within 1 rem of the expanded header and SHALL use less top and bottom padding in that card than the standard card style, while keeping its horizontal padding, width and contents. Collapsing the header SHALL reclaim its space without obscuring the card or introducing horizontal page scrolling.

#### Scenario: A phone shows a pending payment
- **WHEN** a pending PayNow payment is opened at 390 by 700 CSS pixels with Standard text and the header collapsed
- **THEN** the amount and the whole QR code are visible without scrolling

#### Scenario: The header is expanded
- **WHEN** the payment page is opened with the header expanded
- **THEN** the gap between the header and the payment card is at most 16 CSS pixels
- **AND** the card's top and bottom padding are no more than 1 rem

#### Scenario: The viewport is narrow with large text
- **WHEN** the payment page is opened at 320 CSS pixels with Extra large text in either header state
- **THEN** nothing scrolls sideways and the actions remain reachable

## MODIFIED Requirements

### Requirement: Shopkeepers can collapse the checkout header

Signed-in checkout and the payment page SHALL offer a header toggle at every screen size. The POS SHALL start expanded by default and remember the choice in the current browser across sales, payments and reloads, using one preference for both pages. When collapsed, the page SHALL remove the header bar and show an icon-only Show header control at the top right, keeping the shop name visible and clear of the control. Both states SHALL support touch and keyboard operation with English and Simplified Chinese labels.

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

#### Scenario: The header choice follows the shopkeeper to the payment page
- **WHEN** the shopkeeper hides the header at checkout and generates a QR, or opens a payment from Recent payments
- **THEN** the payment page opens with the header collapsed
- **AND** showing the header there makes checkout open expanded afterwards

#### Scenario: A payment of any status is opened
- **WHEN** a pending, received, voided, cash or inactive-shop payment is opened
- **THEN** its page offers the same Hide header and Show header control and applies the stored choice

#### Scenario: A different page or browser is opened
- **WHEN** a browser with a collapsed header opens the public home, reports, settings, shop selection, the void confirmation or Profile
- **THEN** that page shows its regular header without the toggle
- **AND** another browser with no preference starts checkout and the payment page expanded

#### Scenario: The preference cannot be read or saved
- **WHEN** browser storage is unavailable or contains an unsupported value
- **THEN** the page starts expanded and the shopkeeper can still hide and restore the header on the page

#### Scenario: Collapsed checkout is viewed on a narrow screen
- **WHEN** checkout or the payment page is collapsed at 320 CSS pixels wide with Extra large text
- **THEN** the icon has a localized accessible name and a touch target at least 44 by 44 CSS pixels
- **AND** the icon stays clear of the shop name, headings, amount and form controls without introducing horizontal scrolling
