## Why

An audit of the POS found no heavy AI-style decoration, but several craft gaps: the stylesheet names the Geist font and never loads it, so the type differs on every device; five semibold weights are in use; spacing and corner radii are off a common scale; the header links all look like body links; the Reports table is wider than its card; and the landing page never shows the screen the product exists for.

## What Changes

- Ship Geist (latin, variable, SIL Open Font License) from the POS itself and load it, with a `font-src 'self'` page policy. Other scripts use the system font as before.
- Use three weights only: 400, 500 and 600.
- Snap spacing (margins, paddings, gaps) to a 4 px grid, and use one corner scale of 8, 12, 16 and 24 px.
- Quiet header navigation: no underlines, the shop name as plain strong text, the current page marked.
- Let the Reports page use a wider container so its columns fit at desktop widths, keeping the scroll fallback.
- Show a sample payment card (a real QR that encodes no payment, the amount, the recipient line) in the landing hero.
- Figures use tabular numbers everywhere.
- Colours, copy, features and the order of sections do not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos`: the interface uses a shipped font and a consistent spacing, weight and corner scale, and the landing page shows a sample payment card.

## Impact

- `apps/pos/src/view.ts` (stylesheet, header, landing page), `apps/pos/src/brand.ts`, `apps/pos/src/app.ts` (font route and page policy), a font file and its licence in `apps/pos/public/`.
- Tests for the page policy and the stylesheet assertions, plus desktop, 320 px and Extra large text checks.
- `apps/pos/README.md` (font and licence note). No migration and no behaviour change.
