# Design

## Context

The POS persists all sales in PostgreSQL. The repository currently builds a PayNow payload on issue, stores the sale as pending, and confirms receipt in a later update. The table requires a payload, and received rows require a timestamp and receiving account. The same records drive recent payments, the report and CSV export.

## Goals / Non-Goals

Use the existing checkout, transaction history, shop membership and audit model for physical cash. The cashier records the sale amount once the money is received.

## Decisions

### Use separate checkout actions

Keep the existing PayNow submit action and add a clearly labeled **Record cash received** button to the same amount and description form. Use a separate POST action for Cash and share validation, shop authorization, idempotency and error handling with PayNow. The route determines the method. A distinct action lets an older server reject Cash submissions during a rollback instead of interpreting an extra form field as a PayNow payment. Keep PayNow the primary submission action, including when the form is submitted from the keyboard. Both actions use the current shop setup rules.

### Persist the method and status together

Add a constrained `payment_method` column with a `paynow` default for present rows and existing PayNow writers. Allow a nullable payload, with a database check that requires a payload for PayNow and requires Cash rows to have a null payload and received status. Reuse the saved shop and destination snapshots. Write Cash with creation and receipt attribution set to the acting member, and billing and confirmation timestamps set together in one insert. Reuse the existing unique submission keys and reference generation. Compare method, amount and normalized description for duplicate submissions. A separate cash ledger would duplicate shop scoping, references and reporting logic.

### Use the existing receipt state and reports

Reuse payment detail and history with localized Cash and PayNow labels. Show a Cash-specific receipt confirmation and keep QR rendering and serving guarded by method and the applicable PayNow status. Existing pending-only transitions protect confirmed Cash from edits and voids. Add the method to report rows and append `payment_method` to CSV after all existing fields. Existing date and status aggregate queries already include Cash because its initial status is received. Mention the two methods on the public landing page and in the counter guide.

## Risks / Trade-offs

- Recording Cash immediately finalizes the sale. Label the button as a receipt action so shopkeepers know to select it after receiving cash.
- A retry can race with the other checkout action. Keep one unique submission key per checkout and treat a method mismatch as a conflict.
- The CSV gains one field. Append it after existing fields to preserve their positions and document its values.

## Migration Plan

Use a backward-compatible Drizzle migration and include it in the existing POS release workflow. Verify that the dedicated runtime role can read and write the new column through its existing payments table grants. Apply the migration and verify it against pre-upgrade data before releasing the application. An application rollback can continue serving PayNow, keep Cash rows as received history and leave the additive schema in place.
