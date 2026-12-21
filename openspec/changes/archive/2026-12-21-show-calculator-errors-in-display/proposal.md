# Proposal

## Why

The calculator reserves a block of space under its display for error messages, so the dialog never resizes when one appears. That block is empty most of the time and shows as a gap of about 50 px between the display and the keys on a phone, which pushes the keys down and makes the dialog look unfinished.

## What Changes

- Show the calculator's message (cannot divide by zero, result too large, amount out of range) inside the display box, in the place of the total line, in the error colour.
- Remove the separate message block between the display and the keys.
- Keep the frame fixed: the display box reserves the height of the tallest message, so nothing resizes when a message appears, a number is entered or Clear is pressed.
- Keep the message announced to screen readers as a status.

Out of scope: changing the wording of the messages, the calculator's maths, the keys, or the checkout page.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` — where the calculator shows its messages, and a stable frame.

## Impact

Affects the calculator markup and styles in `apps/pos/src/view.ts` and the calculator tests. No route, data, copy or script-logic change beyond which element receives the message text.
