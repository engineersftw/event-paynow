# Tasks

## 1. Language selection and messages

- [x] 1.1 Add Malay and Tamil catalogs, names and short labels in apps/pos/src/locale.ts. Extend unit tests to check every catalog against English, accepted preferences and unsupported-value fallback. Review interpolated messages and payment warnings in both languages.
- [x] 1.2 Extend Singapore date formatters and Open Graph locale mappings in view.ts. Test all four landing pages for document language, localized metadata and accessible sign-in, and verify timestamps against Singapore time.
- [x] 1.3 Update apps/pos/README.md with the four menu options and browser preference behavior. Verify keyboard selection, current labels, reload and sign-in persistence for both new languages in locale and landing tests.

## 2. Shopkeeper workflows

- [x] 2.1 Check shop setup, profile, invitations, reset warnings, payment tags, errors and in-place Cash and PayNow updates for untranslated text. Fix gaps and add integration assertions for both languages including accessible controls and unchanged QR payloads.
- [x] 2.2 Extend report tests to switch between Malay and Tamil and compare filters, sorting, page, totals, user-entered values and CSV output before and after switching.
- [x] 2.3 Exercise both languages with browser tests at 320 px with Extra large text and in landscape. Adjust styles where needed and verify readable glyphs, reachable menus, header toggle, footer, payment actions and stable calculator errors.

## 3. Integration checks

- [x] 3.1 Run `pnpm run check`, `pnpm --filter paynow-pos build` and `pnpm --filter paynow-pos test` with POS_TEST_DATABASE_URL set to a test database. Verify the existing English and Simplified Chinese flows still pass alongside Malay and Tamil.
