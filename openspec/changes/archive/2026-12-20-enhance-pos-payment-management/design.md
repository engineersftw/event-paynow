# Design

## Context

Express renders the checkout and payment pages from owner-scoped queries in `PosRepository`. Creation stores the initial amount and QR payload together and identifies retries by owner and submission ID. The payment reference is the row's primary key, the detail URL, and the reference encoded in the QR. Receipt confirmation uses an owner-scoped update that requires `pending`. The home page loads up to 20 recent payments.

## Goals / Non-Goals

**Goals**

- Keep the amount on the payment record, the detail page, and the QR consistent across edits and retries.
- Preserve ownership and the integrity of received payments when actions race across browser tabs.

**Non-goals**

- Editing descriptions after creation, adding a voided-payments browser, or reversing a bank transfer.

## Decisions

1. **Store the description as a POS note.** Add a nullable description to `payments`, trim it at input, and treat empty input as absent. Enforce a 120-character limit consistently for Unicode and escape the value in HTML. Keep the current reference in both PayNow payload fields that currently carry it. Putting the note in the QR would expose it outside the POS and subject it to the QR field's shorter character limit.
2. **Edit the existing row and its payload together.** Factor the QR payload construction out of issuance so an edit can reuse it with the payment's saved merchant and payee snapshot. Commit the amount and payload in the same guarded update. Keep the reference, creation time, and owner stable. Retain the original issuance amount separately from the current amount so a replay of the original form can reopen the record after an edit. A nullable original amount can fall back to the current amount until the first edit, keeping earlier rows and inserts compatible. Compare repeated creation requests against that original amount and the saved description. Voiding and creating a second row for an edit would change the reference and make a single sale appear as two records.
3. **Use a revision to guard pending actions.** Add a payment revision with a default for existing rows. Include it in the edit, void, and receive forms. Condition writes on owner, pending status, and the expected revision, and advance it on a change. If a form predates an amount edit, show the current state and require a fresh action, including for receipt confirmation. Treat an unchanged amount as a no-op and preserve idempotent receipt and void outcomes. Guarding only on status cannot distinguish two active checkout pages showing different amounts.
4. **Retain voided rows and filter them in the query.** Add `voided` and a void timestamp to the status constraint, with receipt fields absent on void. Render a confirmed void with its status and no payment actions. The existing pending-only image route serves no QR for that row. Filter voided rows before the existing list limit and preserve access via the owner's existing detail link. Deleting the row would remove the detail and release its submission ID, allowing an old form to recreate the payment.

## Risks / Trade-offs

- The POS can replace or retire the QR it serves, but it cannot revoke a screenshot or a QR already displayed in a banking app. Tell the shopkeeper to use the replacement QR and to confirm the received amount against their bank before marking it received.
- The current app can run after the schema migration while all rows still use its known statuses. Once operators void transactions, the previous app's views cannot render those rows correctly. Keep a void-aware app version available for recovery after the feature goes live.

## Migration Plan

1. Ship a forward Drizzle migration and journal entries. Preserve the baseline SQL and legacy schema fingerprint used to adopt older installations. Cover an empty database, a baseline-only database with saved pending and received rows, and the legacy adoption path. Update tests that assumed a one-entry journal or that the latest schema matched the legacy fingerprint.
2. Use the existing POS release workflow to migrate before deploying. Exercise existing payment links, description display, amount correction, voiding, and receipt confirmation on the deployed app. If the app needs recovery after a void has been recorded, deploy a version that understands `voided` and retain the migration history and payment records.
