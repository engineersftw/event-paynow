## MODIFIED Requirements

### Requirement: Shopkeepers can choose the POS language

The POS SHALL offer a keyboard-accessible language switch for English, Simplified Chinese, Malay and Tamil before and after sign-in. It SHALL remember the selected language in the same browser across reloads, return visits, and sign-out and sign-in. English SHALL be the default when no supported preference is available.

#### Scenario: First visit without a saved language
- **WHEN** a shopkeeper opens the POS without a saved language preference or with an unsupported preference
- **THEN** the POS opens in English and offers English, 简体中文, Bahasa Melayu and தமிழ் as language options

#### Scenario: Language is selected before Google sign-in
- **WHEN** a shopkeeper selects 简体中文 on the POS sign-in page, signs in with Google, and later signs out or reopens the site in the same browser
- **THEN** the POS continues to use Simplified Chinese until the shopkeeper selects another language or clears the preference

#### Scenario: Language changes while viewing a payment
- **WHEN** a shopkeeper selects a different language from a payment detail page
- **THEN** the POS displays that payment in the selected language without applying a payment action

#### Scenario: Malay and Tamil preferences persist
- **WHEN** a visitor chooses Bahasa Melayu or தமிழ், signs in, reloads checkout and signs out
- **THEN** the chosen language remains active throughout and on the next visit in that browser

### Requirement: POS screens and feedback use the selected language

The POS SHALL localize its landing page, navigation, profile, shop management, reports, sign-in and store setup, checkout, tags and recent payments, payment details, statuses and confirmations, and user-facing validation and errors. Page titles, accessible names and descriptions, and the document language SHALL match the selection. Transaction dates and times SHALL use the selected locale and Singapore time.

#### Scenario: The shopkeeper uses the counter in Chinese
- **WHEN** a shopkeeper in Simplified Chinese opens checkout, generates a QR, and edits, voids, or records receipt of a payment
- **THEN** the POS shows the relevant controls, status text, confirmation copy, and dates in Simplified Chinese, with accessible QR text in the same language

#### Scenario: The shopkeeper encounters an error
- **WHEN** sign-in fails, an amount is invalid, a payment is unavailable or stale, or a save fails
- **THEN** the POS explains the problem and available next action in the selected language

#### Scenario: A visitor opens the localized landing page
- **WHEN** the visitor chooses Bahasa Melayu or தமிழ்
- **THEN** the document language is respectively `ms-SG` or `ta-SG` and the social preview locale is respectively `ms_SG` or `ta_SG`
- **AND** the landing page, preview title, description and image alternative text use that language

#### Scenario: The counter updates in Malay or Tamil
- **WHEN** a shopkeeper using Malay or Tamil records cash or generates a PayNow QR and confirms receipt through in-place navigation
- **THEN** the updated controls, accessible names, payment status and feedback remain in the chosen language

#### Scenario: A member switches from Malay to Tamil on a filtered report
- **WHEN** the member changes language while viewing a report filtered by date, status and tags
- **THEN** the same results and totals appear with Tamil labels and Singapore timestamps formatted for Tamil
- **AND** exporting the same results preserves the CSV columns and values

### Requirement: Locale changes preserve transaction data

The POS SHALL preserve transaction amounts in SGD, input validation, PayNow references and QR payloads, and the contents of store names, recipient names, tags and descriptions across languages.

#### Scenario: The same pending payment is shown in both languages
- **WHEN** a shopkeeper switches between any two supported languages while viewing a pending payment
- **THEN** the displayed currency and amount, store name, recipient name, tags, description and PayNow reference are preserved
- **AND** the QR decodes to the same destination, fixed amount, and reference

### Requirement: Shopkeepers can collapse the checkout header

Signed-in checkout and the payment page SHALL offer a header toggle at every screen size. The POS SHALL start expanded by default and remember the choice in the current browser across sales, payments and reloads, using one preference for both pages. When collapsed, the page SHALL remove the header bar and show an icon-only Show header control at the top right, keeping the shop name visible and clear of the control. Both states SHALL support touch and keyboard operation with labels in the selected POS language.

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

### Requirement: Checkout offers a sale calculator

Signed-in checkout SHALL offer a small calculator icon button beside Amount when a new sale can be entered. The button SHALL open a modal with a decimal keypad and addition, subtraction, multiplication and division. The modal SHALL support touch and keyboard use, contain focus while open and use labels in the selected POS language.

#### Scenario: A shopkeeper totals several items
- **WHEN** the shopkeeper opens the calculator and enters 4.80 + 2.35 + 1.10
- **THEN** the calculator shows a total of SGD 8.25

#### Scenario: A shopkeeper multiplies by quantity
- **WHEN** the shopkeeper calculates 3.75 × 4
- **THEN** the calculator shows SGD 15.00

#### Scenario: The modal is used on a narrow screen
- **WHEN** a shopkeeper opens the calculator at 320 CSS pixels with Extra large text
- **THEN** the keypad and modal actions are reachable without horizontal scrolling
- **AND** the checkout controls behind the modal cannot receive focus until the modal closes

### Requirement: Language is chosen from a compact dropdown

The POS SHALL present the language choice as one dropdown at the top right of every page, signed in or not, with a globe icon and a short label of the current language (`EN` for English, `中` for Simplified Chinese, `MS` for Malay and `TA` for Tamil). The options SHALL be named in their own language (English, 简体中文, Bahasa Melayu, தமிழ்). The dropdown SHALL be operable by keyboard and have an accessible name in the selected language.

#### Scenario: The shopkeeper opens the dropdown
- **WHEN** a shopkeeper opens the language dropdown on a phone-width screen
- **THEN** it lists English, 简体中文, Bahasa Melayu and தமிழ் with the current one marked, and the header shows only the globe and the current short label while it is closed

#### Scenario: The shopkeeper changes language
- **WHEN** a shopkeeper selects a different language
- **THEN** the POS reloads the same page in that language, as the existing language rules require

### Requirement: The calculator shows its messages inside the display

When a calculation cannot be used, because it divides by zero, is too large, or gives an amount outside the checkout range, the calculator SHALL show the explanation inside its display box in the place of the total line, in an error colour, and SHALL announce it as a status to assistive technology. With no message, the display SHALL show the entry and the total as before. The display SHALL reserve the height of the longest message in the selected language and text size, so the modal does not change position or size when digits are entered, a message appears or disappears, or Clear is used. There SHALL be no empty block between the display and the keypad.

#### Scenario: A shopkeeper divides by zero
- **WHEN** the shopkeeper enters 6 ÷ 0
- **THEN** the display shows the divide-by-zero explanation where the total would be
- **AND** Apply amount stays disabled and the modal's position and size are unchanged

#### Scenario: The shopkeeper corrects the calculation
- **WHEN** the shopkeeper presses Backspace or Clear after a message
- **THEN** the message disappears, the total line returns, and the modal does not move or resize

#### Scenario: A message is announced
- **WHEN** a message appears
- **THEN** screen reader users hear it as a status without moving focus

#### Scenario: The keypad sits close to the display
- **WHEN** the calculator opens at 390 CSS pixels wide with Standard text and no message
- **THEN** the gap between the display box and the first row of keys is no more than 16 CSS pixels

#### Scenario: A long message on a narrow screen
- **WHEN** the longest message is shown at 320 CSS pixels wide with Extra large text in any supported language
- **THEN** it wraps inside the display, is not clipped, the modal does not resize and nothing scrolls sideways
