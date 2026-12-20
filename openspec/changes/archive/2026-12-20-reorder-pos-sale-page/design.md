# Design

## Context

`paymentPage` in `apps/pos/src/view.ts` renders, in order: shop name, status badge, a payment-method line, the amount heading, a reference line, the description, any error, who acted, then either the QR with its notes and actions or a plain status line. The method and reference lines share the `.reference` style.

## Goals / Non-Goals

**Goals:** Amount and description first; status, method and reference grouped below the QR; no behaviour change.

**Non-Goals:** New copy, routes, or changes to who-acted lines.

## Decisions

### Reorder the markup, keep one details group

Render in this order: shop name, amount heading, description, error, QR block (QR, replacement note, bank-check note), Mark as received, details group, who-acted list, Edit amount and Void links. The details group is one `<dl class="payment-meta">` holding Status (the existing badge), Payment method and Reference, so the three items stay together and the reference remains selectable text. For payments without a QR the group follows the description and the existing status line and New sale button follow it.

Placing the group after Mark as received keeps the primary action as close to the QR as today; the group is reference information the shopkeeper rarely needs while waiting for payment. The alternative, the group directly under the QR, pushes Mark as received lower on a phone.

### Reuse existing styles

The group reuses `.reference` colours and the badge classes, with a small grid for label and value. The error and who-acted blocks keep their classes. No copy is added.

### Tests assert order, not exact markup

Tests compare element positions in the rendered HTML (amount before description before QR before details) and use Chromium at 320 px with Extra large text in both languages to check there is no sideways scroll and that the amount is visible without scrolling on a 650 px high viewport.

## Risks / Trade-offs

- Status is less prominent for pending payments. The badge stays visible in the group and received or voided status is also shown by the page's wording and the shop history.
- Tests that match the old order of lines need updating.

## Migration Plan

Presentation only. Ship with the normal release; no data or configuration change.
