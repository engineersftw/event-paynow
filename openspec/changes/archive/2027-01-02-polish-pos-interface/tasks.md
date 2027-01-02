# Tasks

## 1. Type

- [x] 1.1 Serve the Geist font (file and licence already in `public/`) from a hashed path via `brand.ts`, add `@font-face` and `font-src 'self'` to the page policy, and set the font stack. Limit weights to 400, 500 and 600 and give headings, `strong` and table headers an explicit weight. Use tabular numbers on the root.

## 2. Scale

- [x] 2.1 Snap margins, paddings and gaps to 4 px steps and the corners to 8, 12, 16 and 24 px across the stylesheet.

## 3. Screens

- [x] 3.1 Quiet the header navigation (no underlines, current page marked, shop name plain), and widen the Reports container so its columns fit.
- [x] 3.2 Add the sample payment card to the landing hero.

## 4. Checks and documentation

- [x] 4.1 Update the tests that assert the page policy or stylesheet rules. Check desktop, 320 px, Extra large text and all four languages for overflow. Note the font and its licence in `apps/pos/README.md`. Run the POS build, Biome and the PostgreSQL-backed suite.
