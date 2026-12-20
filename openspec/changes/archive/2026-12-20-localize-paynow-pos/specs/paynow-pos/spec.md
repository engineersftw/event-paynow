# Spec Delta

## ADDED Requirements

### Requirement: Shopkeepers can choose the POS language

The POS SHALL offer a keyboard-accessible language switch for English and Simplified Chinese before and after sign-in. It SHALL remember the selected language in the same browser across reloads, return visits, and sign-out and sign-in. English SHALL be the default when no supported preference is available.

#### Scenario: First visit without a saved language
- **WHEN** a shopkeeper opens the POS without a saved language preference or with an unsupported preference
- **THEN** the POS opens in English and offers English and 简体中文 as language options

#### Scenario: Language is selected before Google sign-in
- **WHEN** a shopkeeper selects 简体中文 on the POS sign-in page, signs in with Google, and later signs out or reopens the site in the same browser
- **THEN** the POS continues to use Simplified Chinese until the shopkeeper selects English or clears the preference

#### Scenario: Language changes while viewing a payment
- **WHEN** a shopkeeper selects the other language from a payment detail page
- **THEN** the POS displays that payment in the selected language without applying a payment action

### Requirement: POS screens and feedback use the selected language

The POS SHALL localize its navigation, sign-in and store setup, checkout and recent payments, payment details, statuses and confirmations, and user-facing validation and errors. Page titles, accessible names and descriptions, and the document language SHALL match the selection. Transaction dates and times SHALL use the selected locale and Singapore time.

#### Scenario: The shopkeeper uses the counter in Chinese
- **WHEN** a shopkeeper in Simplified Chinese opens checkout, generates a QR, and edits, voids, or records receipt of a payment
- **THEN** the POS shows the relevant controls, status text, confirmation copy, and dates in Simplified Chinese, with accessible QR text in the same language

#### Scenario: The shopkeeper encounters an error
- **WHEN** sign-in fails, an amount is invalid, a payment is unavailable or stale, or a save fails
- **THEN** the POS explains the problem and available next action in the selected language

### Requirement: Locale changes preserve transaction data

The POS SHALL preserve transaction amounts in SGD, input validation, PayNow references and QR payloads, and the contents of store names and descriptions across languages.

#### Scenario: The same pending payment is shown in both languages
- **WHEN** a shopkeeper switches languages while viewing a pending payment
- **THEN** the displayed currency and amount, store name, description, and PayNow reference are preserved
- **AND** the QR decodes to the same destination, fixed amount, and reference
