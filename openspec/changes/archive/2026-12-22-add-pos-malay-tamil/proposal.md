# Proposal

## Why

Shopkeepers who prefer Malay or Tamil currently have to use English or Simplified Chinese to take payments and manage shops. Supporting both languages throughout PayNow POS lets them read checkout instructions, payment confirmations and errors in their preferred language.

## What Changes

- Add Bahasa Melayu and தமிழ் to the existing browser language selector before and after sign-in. Keep English as the default.
- Localize the public landing page, social preview text, signed-in screens, interactive feedback and accessible labels. Format dates in the selected locale using Singapore time.
- Keep transaction data, PayNow QR codes, user-entered text and CSV exports stable when switching languages.
- Verify the language menu, calculator and payment controls remain usable on small screens with enlarged text.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos` expands language selection, localized screens and checkout controls to four languages.

## Impact

Changes affect POS message catalogs, HTML rendering, layout tests and usage documentation. No database migration, new service, Telegram bot change or shared QR library change is needed.
