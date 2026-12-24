## Context

`paymentPage` in `apps/pos/src/view.ts` builds the page from a shared `details` block (status badge, method, reference and tags), an optional actors list, the edit form and the photo. The photo image, `photoImage`, is currently printed on the line after the description, which is above the QR for a pending PayNow payment. The `details` block appears after the QR and the Mark as received form for pending PayNow payments, and right after the description for other payments.

## Decisions

- **Place the image right after `details` in both branches.** For a pending PayNow payment the order becomes amount, description, QR, recipient, Mark as received, status and tags, photo, actors, edit forms, links. For other payments it becomes amount, description, error, status and tags, photo, actors and the rest. This needs `${photoImage}` removed from its current line and added after `${details}` in the two branches, with no new markup.
- **Keep the controls where they are.** The Add, Replace and Remove photo section stays after Edit details, so the existing `.payment-edit + .payment-links` spacing is unchanged.
- **No CSS change.** The figure already uses `margin: 1rem 0`, which gives the same gap below the tags that it gave under the description.

## Risks / Trade-offs

- For pending payments the photo now sits below the QR and the Mark as received button, so it is further down the page. That is the intent: the QR stays the first thing the customer sees.
