# Design

## Context

The POS validates and saves an optional description at checkout. Its retry check compares the submitted details with the stored sale, and amount edits keep the original amount for that comparison. Payment edits already check the active shop and guard state changes with a revision. Reports have separate date totals and filtered row queries, and CSV streams the filtered result.

## Goals / Non-Goals

- Keep tags optional in the counter flow. Reuse the same picker on checkout and Edit details.
- Make tags reusable within a shop and useful for filtering and export. A separate category hierarchy and a settings screen for renaming, merging, or deleting tags are outside scope.

## Decisions

- Use a shop tag table with a unique normalized key per shop and a payment-tag link table with unique payment/tag pairs. Enforce same-shop references and cascade links when a sale is deleted. Keep reusable tags when an operator resets sales. Add backward-compatible Drizzle migrations and extend the production runtime grants for the new tables and fields.
- Trim and normalize names for case-insensitive matching while preserving the saved label for display. Accept up to ten tags per sale and 40 characters per tag. Use the same validation for typed and existing labels. Show a bounded list of shop suggestions on focus and filter on input. Keep new labels in the form until a sale or edit succeeds. Preserve draft tags on recoverable errors and keep an ordinary form path for checkout without client navigation.
- Write new tags and their links atomically with sale creation or details edits. Preserve original normalized submission values separately from editable details so a retry can return its existing sale without rewriting the current description or tags. Cover legacy sales when the original details are first edited. Compare tags as a set on retry. Keep any changed original submission subject to the existing conflict behavior.
- Use active-shop and membership checks, existing state/revision guards, and the same description rules for Edit details. Increment the revision when details change. Keep the existing QR payload and recipient fields intact. Escape user-entered labels in every signed-in view and localize the picker and errors in English and Simplified Chinese.
- Filter report rows using tag existence before pagination, so a payment matching several tags is counted once. Keep the existing date-wide totals and reuse the filter for CSV. Append a single quoted `tags` field using a JSON array to preserve punctuation and multiple labels unambiguously.

## Risks / Trade-offs

- Retry and edit requests can race with another shopkeeper or a reset. Test transaction rollback, concurrent tag creation, stale revisions, and retries after metadata edits.
- Large tag lists can slow suggestions and report queries. Bound suggestions and fetch the tags for visible rows in batches. Test that a stale shop selection reveals no other shop's tags.
