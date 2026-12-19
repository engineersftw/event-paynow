# Tasks

## 1. Payment schema

- [x] 1.1 Add a forward Drizzle migration and update the payment model for optional descriptions, original issuance amount, revision, and void status and timestamp. Verify fresh installs, baseline upgrades with existing pending and received rows, and legacy adoption in disposable PostgreSQL. Keep the original baseline and legacy fingerprint intact.

## 2. Checkout description

- [x] 2.1 Add the optional description to the checkout form, save and render it as plain text on detail and recent payments, and match creation retries against the original inputs. Test omitted, trimmed, unsafe HTML, and over-limit values, conflicting retries, and a QR payload that continues to carry only the existing reference fields.

## 3. Pending payment actions

- [x] 3.1 Implement the shared QR payload construction and revision-guarded amount update, using the saved merchant and payee fields. Protect receipt confirmation against stale revisions. Test an edited QR by decoding its amount and reference, a store destination change, invalid input, the original generation retry, stale receipt confirmation, and conflicting edits.
- [x] 3.2 Add void confirmation, a guarded void transition, an owner-only voided detail, and exclusion from recent payments before the list limit. Test repeated voids, access from another account, unavailable QR and receipt actions after void, and void racing with an edit or receipt confirmation. Add the payment management instructions and old-QR guidance to the POS README.

## 4. Counter flow verification

- [x] 4.1 Run the POS build, unit and PostgreSQL integration tests, including a browser flow that creates a described sale, corrects its amount, and voids it. Verify the updated amount appears before voiding, the voided sale disappears from home, and a separate received payment remains visible.
