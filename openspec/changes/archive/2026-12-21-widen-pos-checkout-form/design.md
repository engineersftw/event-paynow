# Design

## Context

The checkout template already renders the sale card before Recent payments in document order. The checkout workspace stylesheet puts them side by side above 660 CSS pixels and caps the workspace at 58 rem. The application content area already provides gutters and a 72 rem maximum width.

## Goals / Non-Goals

- Use the full available checkout content width while retaining the app's gutters and maximum page width.
- Keep the form compact, maintain keyboard order, and preserve usable controls at supported text sizes.
- Payment submission, history queries, and the layout of other pages are outside this change.

## Decisions

- Stack the cards within the checkout workspace and let the existing main element govern width.
- Group amount and description together in the first column and keep the existing payment method fieldset and submit button in the second. Keep a single form and the existing input names, labels, submission fields and radio selectors.
- Start the two-column layout at 768 CSS pixels with Standard text. Allow the layout to stack earlier where a larger text setting leaves insufficient room. Keep headings, warnings and validation messages above both columns.
- Keep the compact spacing and collapsible header behavior. Use the same card stack when a shop is inactive and checkout shows its status and settings link.

## Risks / Trade-offs

- Recent payments may require scrolling on shorter screens. Verify that the sale controls stay usable at the reported 1024 by 600 tablet viewport.
- Long shop names and localized labels can wrap. Check both supported languages and Extra large text for overflow.
