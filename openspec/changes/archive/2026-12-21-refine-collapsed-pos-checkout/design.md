# Design

## Context

The checkout header uses a native disclosure with a summary control. Closing it hides the navigation, but the summary stays in flow inside the styled outer header. The New sale card uses the same responsive padding as other cards.

## Goals / Non-Goals

- Reclaim the collapsed header row and show one small restore icon.
- Keep the two-column checkout layout, existing form state and browser preference behavior. Scope the card padding change to New sale.

## Decisions

- Keep the existing disclosure and its browser-local preference. Style the checkout header from the disclosure state so the collapsed wrapper has zero height, a transparent background and no divider. Keep the summary usable when scripting or storage is unavailable.
- Reuse the existing chevron and position its collapsed target at checkout's top-right corner, out of normal flow. Anchor it to the top of the page so it scrolls with checkout. Keep the visible control icon-only, use the existing localized Show header name for assistive technology and retain a visible focus indicator.
- Reserve inline clearance beside the card heading if needed, especially for long shop names and Extra large text. Leave the sale inputs and Recent payments unobstructed.
- Cap the New sale card's block padding at 1 rem in both header states. Retain the shared inline padding and existing control sizing.

## Risks / Trade-offs

- An out-of-flow control can overlap the card on small screens. Verify its bounds on a narrow viewport with Extra large text and long shop names, and on the 1024 by 600 tablet viewport.
