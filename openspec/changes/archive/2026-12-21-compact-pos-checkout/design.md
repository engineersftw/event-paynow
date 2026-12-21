# Design

## Context

In `apps/pos/src/view.ts`, the shared main padding and checkout workspace margin stack vertically. At 1024 × 600 with a 16 px root font, they contribute 48 px and 24 px respectively. The existing header holds interactive dropdowns and a horizontally scrollable landscape row. Checkout already shows the shop name inside the card.

## Goals / Non-Goals

Give checkout more usable height in both states while preserving the current sale. Scope the change to the signed-in checkout renderer, including validation responses. Other POS pages retain their normal navigation.

## Decisions

### Keep the toggle available in both states

Wrap the checkout header in an initially open native disclosure. Use a compact chevron summary with localized Hide header and Show header names, visible keyboard focus and a touch target of at least 44 × 44 CSS pixels. Reserve a slot at the edge of the expanded header outside the horizontal scroller. When closed, keep only the restore control in a compact strip. Keep the sale card and shop label outside the disclosure. Test the existing nested preference and shop disclosures independently.

Native disclosure supports keyboard and touch even with scripts disabled. A preference form like the language selector would reload the page and risk discarding entered values.

### Store one browser preference

Enhance the disclosure with a small checkout script that reads a single local storage key on load and writes the state on toggle. Handle storage exceptions and unknown values. Use a per-response nonce following the existing invite page pattern and restrict the script permission to checkout responses, including redisplayed sale forms. Keep user content out of the script. A server-side profile preference would carry a device-specific layout choice to other devices.

### Remove stacked spacing

Give checkout an explicit layout marker. Set one top padding of at most 1 rem and zero the workspace top margin. Retain the existing horizontal gutters, card spacing and responsive column breakpoint. A global main padding change would affect unrelated pages.

## Risks / Trade-offs

- The current landscape spec assumes the header is visible. Apply the single-row rule when expanded and keep every navigation control accessible after restoration.
- Script or storage restrictions can prevent persistence. The native disclosure still works for the current document. Test both this fallback and persistence with scripts enabled.
- Long names and Extra large text can crowd narrow screens. Reserve space for the toggle and verify that it stays clear of menus and form controls through rotation.
