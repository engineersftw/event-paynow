# Design

## Context

The calculator markup in `view.ts` has a `.calculator-display` box holding a `[data-entry]` line and an `<output data-preview>` total line, followed by a `.calculator-status-slot`: a live `<p role="status" data-status>` stacked in one grid cell with an invisible `aria-hidden` sizer holding all three messages, so the slot is as tall as the longest. The script (`sale-calculator-dialog.ts`) writes the message into `[data-status]` on every key. The slot keeps the dialog from resizing, but it is a separate band between the display and keys, plus margins, so it shows as empty space.

## Goals / Non-Goals

**Goals:** Same fixed frame, no empty band; message where the shopkeeper is looking.

**Non-Goals:** New copy, a second status element, or changes to the calculator state logic.

## Decisions

### Stack the message with the total line in the display

Inside `.calculator-display`, put the `<output data-preview>` and the `<p role="status" data-status>` in one grid cell, with the hidden sizer of all three messages in the same cell. The cell is as tall as the tallest of the total line and the longest message, so the box is fixed. The entry line above stays one fixed line. The old `.calculator-status-slot` block and its margins are removed.

### Show one at a time

When the status text is non-empty, the display gets a `has-message` state (set by the script, or via `:has([data-status]:not(:empty))` in CSS to avoid a script change) that hides the total line with `visibility:hidden` and shows the message; with no message the reverse. Using `visibility:hidden` keeps the cell height and removes the "—" total from the accessibility tree while a message is shown. The `<p role="status">` stays in the DOM so every message change is announced. Changing the live region's text, not its visibility, is what triggers the announcement.

### Keep the script as it is

`sale-calculator-dialog.ts` already writes the message into `[data-status]`. Preferring the CSS `:has()` state means no script change. If `:has()` support is a concern for the shopkeepers' browsers, add a `data-message` attribute in `render()` instead. Both are one line.

### Reduce the gap by measurement, not by copy

The gap shrinks because the tallest message now replaces one 1.5 em line instead of adding a separate block. The range message is the longest (about 80 characters) and wraps to two lines at 390 px and three at 320 px with Extra large text; the display grows to fit it at those settings, which is the cost of a fixed frame. Shortening the wording is a separate decision and not part of this change.

## Risks / Trade-offs

- At the tightest settings the display is taller than at Standard, because it must hold the longest message. The frame stays fixed within any setting.
- The message colour must keep 4.5:1 contrast on the display's light background; the existing red does.
- A hidden total line is not read while a message is shown, which is intended.

## Migration Plan

Presentation only. Ship with a normal release; no data or configuration change.
