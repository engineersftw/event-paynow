# Proposal

## Why

PayNow POS currently presents its checkout and payment controls in English. Offering Simplified Chinese lets more shopkeepers use the same checkout in their preferred language.

## What Changes

- Offer English and Simplified Chinese on the PayNow POS web app. Retain English as the default and offer a language switch before and after sign-in.
- Remember the selected language in the same browser across visits and sign-in sessions.
- Translate the POS sign-in, store setup, checkout, history, payment details, confirmations, and user-facing feedback, including accessibility text. Format transaction dates and times for the selected language in Singapore time.
- Keep SGD, payment references, QR payloads, and shopkeeper-entered data intact as the display language changes.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` gains a selectable, persistent interface language for English and Simplified Chinese.

## Impact

Changes are scoped to the POS web app's Express routes and templates, POS tests, and the POS README. The preference is browser-local and requires no PostgreSQL migration. Google-hosted screens and the Telegram bots are outside this change's scope.
