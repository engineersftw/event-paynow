# Tasks

## 1. Storage and migration

- [x] 1.1 Add the method column, PayNow default and method-specific payload and status constraints in Drizzle. Verify the migration on existing payments, including pending QR payloads and confirmed receipt history, and exercise the new column with the restricted POS runtime role.
- [x] 1.2 Extend sale creation to persist confirmed Cash atomically with the amount, description, reference, receipt time and both actor fields. Verify that Cash retries keep the original confirmation and that concurrent submissions and method conflicts create at most one sale per checkout.

## 2. Checkout and payment views

- [x] 2.1 Add the separate Cash action to checkout and enforce the existing PayNow setup, amount validation, shop membership and stale-tab protections. Verify PayNow remains the default keyboard action and cover both shared-shop and legacy checkout modes in HTTP and browser tests.
- [x] 2.2 Show localized method labels and Cash confirmation in recent payments and detail. Verify the Cash QR endpoint returns no image, pending-only actions cannot change Cash, and the existing PayNow QR and manual receipt flow still work.
- [x] 2.3 Update the landing page and POS counter guide to explain both methods. Verify the English and Simplified Chinese copy against the supported checkout actions.

## 3. Reports and CSV

- [x] 3.1 Add the method to report rows and append `payment_method` to CSV. Document the new field and verify column order, both method values, mixed-method totals, existing status filters and shop isolation in PostgreSQL-backed report tests.

## 4. Integration verification

- [x] 4.1 Run POS build, lint and the PostgreSQL-backed POS test suites. Verify both checkout actions and the report end to end against the migrated schema.
