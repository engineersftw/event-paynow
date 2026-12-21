# Tasks

## 1. Checkout refinements

- [x] 1.1 Remove the collapsed header bar and move its summary out of flow as an icon-only restore control. Verify in browser tests that the control remains reachable by touch and keyboard, carries localized names, preserves draft values, and works without JavaScript or browser storage.
- [x] 1.2 Reduce vertical padding in the New sale card while keeping its horizontal padding. Verify both header states on a 1024 by 600 tablet and a 320-pixel viewport with Extra large text, including icon clearance and the existing no-overflow behavior. Update the POS guide to show how to restore the header with the chevron.

## 2. Verification

- [x] 2.1 Run the POS build and PostgreSQL-backed POS tests, repository checks, and strict OpenSpec validation.
