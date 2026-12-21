# Design

## Context

The checkout template renders a single editable Amount field for both sale methods and uses a per-response nonce for the existing browser script. The server validates positive SGD amounts up to two decimal places and SGD 100,000 through the shared amount helper. The calculator sits before that existing validation and uses the same checkout form for any result the shopkeeper applies.

## Goals / Non-Goals

- Make it possible to total item prices and quantities from checkout with touch or a keyboard.
- Keep calculation state temporary and local to the modal. Item catalogues, line-item storage, taxes and discounts are outside scope.

## Decisions

- Put the icon beside the Amount input. Use a native modal dialog with a labeled keypad, total display, Cancel and Apply amount. Return focus to the opener on close. Keep the opener hidden until the checkout script can initialize the dialog, so checkout can still accept typed amounts when scripting is unavailable.
- Start each opening with a blank calculation. Use familiar pocket-calculator sequencing from left to right. Provide a decimal key, equals, clear and backspace. Let Apply amount finish a complete pending operation so equals is optional.
- Use exact decimal or rational arithmetic for intermediate values, with bounded input and intermediate size. Derive the payable preview and the applied value from the same integer-cent rounding step. Reject divide-by-zero, incomplete calculations and rounded totals outside checkout's supported amount range. Reuse the server-defined amount limit.
- Use the checkout nonce for the calculator script and localize the dialog and status text through the existing locale dictionaries. Place dialog controls outside the sale form and keep amount application local to the input. Leave the PayNow and Cash handlers and database unchanged.

## Risks / Trade-offs

- Sequential arithmetic can differ from an expression with operator precedence. Use an accumulator and clear pending-operation feedback so the keypad behaves consistently.
- Narrow screens with larger text need room for the keypad and action buttons. Allow vertical scrolling inside the modal and verify that the Amount input and launcher still fit side by side.
