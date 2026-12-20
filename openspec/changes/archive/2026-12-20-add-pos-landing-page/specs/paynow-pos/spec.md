# PayNow POS Landing Page

## ADDED Requirements

### Requirement: The POS home URL introduces the app to signed-out visitors

A signed-out request for the POS home page SHALL receive a public landing page. It SHALL explain that shopkeepers enter an SGD amount, show a fixed-amount PayNow QR, verify the bank credit and record receipt manually. The page SHALL offer an accessible Google sign-in action and use the selected POS language, including English by default.

#### Scenario: A shopkeeper discovers the app
- **WHEN** a visitor opens `/` without a signed-in session
- **THEN** the POS returns the product explanation and a Google sign-in action in the initial HTML
- **AND** the visitor can read the explanation without a shop or access to any transaction data

#### Scenario: Reports are available
- **WHEN** the landing page is served with shared shops enabled
- **THEN** it mentions reviewing and exporting shop transactions

#### Scenario: A visitor changes language
- **WHEN** a signed-out visitor switches to Simplified Chinese
- **THEN** the landing page returns in Simplified Chinese with the explanation, language control and working sign-in action

#### Scenario: A shopkeeper opens the POS after signing in
- **WHEN** an authenticated shopkeeper opens the same home URL
- **THEN** checkout, shop selection or store setup opens according to their existing account and active shop

#### Scenario: A private link is opened signed out
- **WHEN** a signed-out visitor opens a protected POS URL
- **THEN** the POS requires sign-in and returns no private shop or transaction data

### Requirement: The POS uses the scan-and-check logo

The POS SHALL use the plum scan-and-check PayNow POS logo in the common site header and the mark as the browser tab icon. The home link SHALL have the accessible name PayNow POS and the branding SHALL fit on narrow screens.

#### Scenario: A visitor views the product on a phone
- **WHEN** the landing page loads on a 360 px wide screen
- **THEN** the logo, language control and sign-in action fit the page without horizontal scrolling

#### Scenario: A shopkeeper uses the signed-in app
- **WHEN** a shopkeeper opens checkout or another signed-in POS page
- **THEN** the same PayNow POS logo is visible and the home link opens the POS home URL

### Requirement: The public POS landing page has a social preview

The initial landing-page HTML SHALL include a canonical link and Open Graph title, description, type, site name, locale, URL, image, image size and image alt text. The page URL and image URL SHALL be absolute and use the configured POS origin. The branded preview image SHALL be publicly fetchable from that origin without sign-in.

#### Scenario: A crawler requests the home URL
- **WHEN** a social crawler fetches the canonical URL without cookies or JavaScript
- **THEN** the response has an English PayNow POS preview with a summary of the shop checkout and a branded landscape image
- **AND** a request to that image URL succeeds with the declared image type and dimensions

#### Scenario: The POS runs at a configured origin
- **WHEN** the POS generates social metadata for its configured public origin
- **THEN** the canonical link and Open Graph page and image URLs match that origin even if the request sends a different Host header

#### Scenario: An authenticated page is opened
- **WHEN** a shopkeeper opens checkout, a report or a transaction detail
- **THEN** the POS keeps shop and transaction data out of Open Graph metadata
