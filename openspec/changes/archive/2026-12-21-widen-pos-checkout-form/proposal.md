# Proposal

## Why

On wider screens, Recent payments sits beside New sale and takes up space that the checkout form could use. Giving the form the full content width makes better use of tablet and desktop screens.

## What Changes

- Give the sale card the full width of the checkout content area. On wider screens, put the amount and optional description in the left column, and the payment method and submit action in the right column.
- Put Recent payments below the sale card, spanning the same content width.
- Stack the form fields on narrow screens and keep the existing compact spacing below the header.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos` changes the responsive checkout layout and updates the compact-spacing requirement to reflect the stacked cards.

## Impact

Affects the signed-in checkout template, styles, browser tests and POS guide.
