# Tasks

## 1. Recipient name in settings

- [x] 1.1 Add migration `0007` and Drizzle columns `stores.recipient_name` and `payments.recipient_name` (nullable, 1 to 80 characters when set), extend the `Store` type and the shop and store queries, and test the migration on a database with existing shops and payments.
- [x] 1.2 Add the required Name shown to payers field to the Store settings and create-shop form, validate it (trim, 1 to 80, no NUL) in `saveStore`, and store it in `createShop`, `saveShop` and the solo `saveStore`. Add English and Simplified Chinese copy. Test missing, blank, over-length, valid and Chinese names, with entered values kept on error.
- [x] 1.3 Show a checkout notice linking to Store settings for a shop without a recipient name, in both modes. Test that sales still work.

## 2. Payment page

- [x] 2.1 Snapshot the recipient name onto the payment in `issue()` and show it below the QR with the check-the-recipient note on pending PayNow payments only, escaped and wrapped. Test the snapshot after a later edit, escaping, a payment without a name, and that cash, received, voided and inactive-shop pages show neither name nor note.

## 3. Verification

- [x] 3.1 Update the POS README. Verify in Chromium at 320 px with Extra large text in English and Simplified Chinese that a long name wraps below the QR, the note is readable, and nothing scrolls sideways. Run the POS build, Biome and the PostgreSQL-backed suite, including the runtime-grants rollout test for the new columns.
