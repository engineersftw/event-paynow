# Tasks

## 1. Footer

- [x] 1.1 Add the footer markup to `page()` after `</main>` in both the checkout and plain branches, with English and Simplified Chinese wording in `locale.ts` and the two link addresses as constants. Add the small, centred, muted `site-footer` styles to the stylesheet.

## 2. Tests and documentation

- [x] 2.1 Test that one footer, with the right names and links, `target="_blank"` and `rel="noopener noreferrer"`, ends the sign-in, checkout, payment, report, Store settings, shops, invitation, profile and error pages, in English and Simplified Chinese. Add a Chromium test at 320 px with Extra large text for no sideways scroll and no overlap, and one that opens a recent payment in place and finds exactly one footer.
- [x] 2.2 Update the POS README. Run the POS build, Biome and the PostgreSQL-backed suite.
