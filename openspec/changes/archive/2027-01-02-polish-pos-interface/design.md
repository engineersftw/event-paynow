## Context

The whole POS stylesheet is one string in `view.ts`, served at a hashed path. It sets `font-family:Geist,system-ui` without any `@font-face`, uses weights 600 to 750 in five steps, spacing in arbitrary rem values and ten different corner radii. The page policy is `default-src 'none'; style-src 'self'; img-src 'self'; ...`. Brand images are served from `public/` through `brand.ts` with content-hashed paths.

## Decisions

- **Geist, self-hosted.** Use `geist-latin-wght-normal.woff2` from `@fontsource-variable/geist` (30 KB, SIL OFL 1.1), copied into `public/` with its licence, served from a hashed path by `brand.ts` like the logo, and declared with `font-display: swap` and a variable weight range. The page policy gains `font-src 'self'`. Chinese, Malay and Tamil fall back to system fonts by character, as before.
- **Mechanical snap, then look.** Round every rem value in `margin*`, `padding*` and `gap` declarations to the nearest 4 px step (minimum 2 px), and map the ten radii to 8, 12, 16 and 24 px. Weights 625 to 750 become 600; headings, `strong` and table headers get an explicit 600 instead of the browser's bold. Then check screenshots at 1280 px and 390 px and fix anything that moved for the worse.
- **Quiet navigation.** The header links become plain secondary-colour text with no underline, underlined only on hover and focus. The current page is primary colour with 600 weight. The shop name loses its underline and keeps its size.
- **Reports width.** `main:has(.report-table)` gets a wider cap so the eleven columns fit at desktop width. The existing horizontal scroll stays for narrow screens.
- **Landing sample.** The intro gets a white card with `SGD 12.50` and an inline QR drawn by the shared library from a harmless text payload (no PayNow template, no logo), marked `role="img"` with the existing scan wording, rendered once at startup. It sits under the button and shrinks on small screens.
- **Figures.** `font-variant-numeric: tabular-nums` on the root.
- **Not changed.** Colours, copy, features, section order and the disclaimer.

## Risks / Trade-offs

- Geist has slightly different metrics from the system font, so line breaks can move. Layout tests at 320 px and Extra large text catch overflow.
- Rounding spacing can shift fixed-height arrangements such as the header rows; the existing layout tests cover them.
- One more file to serve and cache (30 KB, immutable).
