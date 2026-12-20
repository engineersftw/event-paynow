# Tasks

## 1. Language selection and persistence

- [x] 1.1 Add supported locale identifiers, typed message catalogs, and per-request locale resolution. Verify complete catalog keys and English fallback for missing or unsupported preferences.
- [x] 1.2 Add the shared language switch, HTML language metadata, and the same-origin preference endpoint. Test switching from sign-in and payment detail, reloading, persistence across sign-out and sign-in in the same browser, and rejection of cross-origin requests and external return targets. Document the browser preference in the POS README.

## 2. POS localization

- [x] 2.1 Translate the shared navigation, POS sign-in and store screens, and the checkout and recent payments views. Test the selected document language, localized validation, and display of escaped store names and descriptions. Verify timestamps use the selected locale and Singapore time.
- [x] 2.2 Translate payment details and statuses, QR alternative text, edit and void confirmations, receipt text, and remaining user-facing errors in the router. Test both languages for payment errors, verify unchanged amounts and decoded QR payloads across a language switch, and retain the existing health response and QR endpoint behavior.

## 3. Counter flow verification

- [x] 3.1 Run the POS build, lint, unit, and PostgreSQL integration tests. Exercise a mobile browser flow that selects 简体中文, signs in through the fake Google flow, creates a payment, switches language on that payment, and uses the existing payment controls. Verify QR display and accessible labels in both languages.
