# Tasks

## 1. Tag storage and payment writes

- [x] 1.1 Add the PostgreSQL tag and link tables, indexes, constraints and runtime grants. Verify migration compatibility with existing sales, shop isolation, restricted runtime access and link cleanup when sales are reset.
- [x] 1.2 Save tags atomically with PayNow and Cash checkout. Preserve original submission details for retries before and after edits. Verify validation, order-independent retries, concurrent naming, rollback, and rejection of changed or stale submissions.
- [x] 1.3 Add a guarded details edit for pending and confirmed payments. Verify updating and clearing the description and tags, rejecting unauthorized, inactive, voided and stale edits, and preserving amounts, QR payloads and attribution.

## 2. Counter and reports

- [x] 2.1 Add the localized tag picker to checkout and Edit details and show tags in payment details and Recent payments. Verify suggestions on focus and typing, inline creation, keyboard and touch access, ordinary form fallback, and draft preservation in single-page checkout.
- [x] 2.2 Show and filter tags in Reports, persist filters across navigation, and append tags to CSV. Verify deduplicated rows, date-wide totals, pagination, empty selections, CSV safety and matching report and export rows. Update the POS guide and release notes for tag filtering and the CSV format.

## 3. Verification

- [x] 3.1 Run the POS build, PostgreSQL-backed POS tests and browser coverage, repository checks, and strict OpenSpec validation.
