# Tasks

## 1. Move the photo

- [x] 1.1 In `paymentPage` (`apps/pos/src/view.ts`), remove `${photoImage}` from the line after the description and add it directly after `${details}` in the pending PayNow branch and the other-payments branch.
- [x] 1.2 Add a test that the photo comes after the tags and, for a pending PayNow payment, after the QR, and that it still comes before the actors and edit sections, for a pending, a received and a voided payment. Run the POS build, Biome and the PostgreSQL-backed suite.
