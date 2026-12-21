## Context

Every POS page is built by `page()` in `view.ts`. Checkout and payment pages wrap their content in `#counter-content` inside `<main class="checkout-main">`, and in-place navigation replaces only that content. Other pages render `<main>${content}</main>`. The Event web app's footer is a `<footer class="site-footer">` with two `<span>` lines and plain anchors.

## Decisions

- **One place.** Add the footer in `page()` after `</main>` in both branches, so every page and error screen gets it and in-place navigation never removes or duplicates it. No page builds its own.
- **Same markup and classes as the Event app** (`site-footer`, a span per line, anchors with `target="_blank" rel="noopener noreferrer"`), restyled with the POS colour variables: 0.8125rem, centred, muted colour, links underlined and inheriting colour, margin about 1.5rem above and 0.5rem below. The footer follows the user's text size setting because it uses `rem`.
- **Wording.** Line one: "Built by <Michael Cheng> , Claude Code AI & ChatGPT Codex." Line two: "<Open Source> with ❤️." The two URLs are constants shared with no other code. Simplified Chinese translates the surrounding words only; names, product names and links do not change.
- **Static and safe.** The footer is constant text and two fixed links. No script, no request on load, no user input, so the CSP (`default-src 'none'`) is unaffected.
- **Checkout header and fixed UI.** The footer is plain content below `<main>`; it does not use fixed positioning, so it cannot cover the calculator, tag picker or the browser's bottom bar.

## Risks / Trade-offs

- The footer adds about 120 px under every page, so short pages scroll slightly further. Margin is kept small to respect the earlier request for compact spacing.
- The Event app's footer is English only. The POS translates it because the rest of the POS is localized; this is a visible choice and easy to revert.
