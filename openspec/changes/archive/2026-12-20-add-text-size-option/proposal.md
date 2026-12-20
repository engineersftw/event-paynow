# Proposal

## Why

Shopkeepers use the POS at a busy counter, often on a phone and sometimes with weaker eyesight. The page text is fixed small, so people must use the browser's zoom each time, and zoom breaks the layout more than larger text would. A built-in text size option, remembered by the browser, makes the counter easier to read at a glance.

## What Changes

- Add a text size control in the header, available before and after sign-in, with three sizes: Standard (100%), Large (125%) and Extra large (150%).
- All POS text scales together (checkout, payment page, reports, settings, sign-in, landing page, errors). The QR image keeps its size.
- The choice is remembered in the same browser across reloads, sign-out and sign-in, like the language. It is not stored on the server or against the account.
- Standard keeps following the browser's own font-size setting.
- Assumption: "the app" is the POS web app. The Telegram bots are not affected, because Telegram controls their text size.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `paynow-pos`: a remembered text size option.

## Impact

- `apps/pos/src/view.ts` (header control, stylesheet, icon sizes), `app.ts` (new cookie and `POST /text-size`), `locale.ts`.
- Tests in `apps/pos/test` including a 320 px Chromium check at the largest size; `apps/pos/README.md`.
- No database change.
