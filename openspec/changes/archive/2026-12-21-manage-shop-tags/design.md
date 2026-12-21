## Context

`shop_tags` (shop, id, key, label) is unique on `(shop_id, key)`; `payment_tags` links sales to a tag by id, with a foreign key that has no cascade. Tags are created today only by `insertTagLinks` during checkout and sale edits. The `/store` page already holds the member list, invitations, deactivate and reset, all inside `writeInShop`.

## Decisions

- **Same rules as checkout.** Add and rename reuse `parsePaymentTags`' rules for one label: trim, NFC, at most 40 characters, no control characters, `normalizeTagKey` for the key. A shop may hold any number of tags; the ten-per-sale limit is unchanged.
- **Rename updates label and key together, by id.** Sale links point at the id, so every sale follows. A key collision with another tag returns 422 with a message and keeps the typed value. Renaming only the capitalization of the same tag is allowed.
- **Add ignores duplicates.** Adding a name that already exists is a no-op with a notice, matching checkout's "same tag" behaviour.
- **Delete is a two-step flow** (`GET /store/tags/:id/delete`, then `POST`), like removing a member. The POST deletes `payment_tags` rows, then the tag, in one transaction inside `writeInShop`. The count shown is read when the page loads; the POST does not require it to match.
- **Any member, active shops only.** The routes use `writeInShop` without `allowInactive`, so an inactive shop shows the section read-only with a short note, and a stale form gets the existing inactive message.
- **Idempotency snapshot.** `payments.submitted_details.tags` stores keys so a retried checkout submission is recognised. After a rename or delete, retrying a very old submission using the old name returns the existing "sale changed" conflict instead of silently succeeding. This is accepted: the retry window is seconds, not days.
- **Grants.** Add UPDATE on `shop_tags (label, key)` and DELETE on `shop_tags`. `test/rollout.test.ts` runs every new route under the restricted login.

## Risks / Trade-offs

- Deleting a heavily used tag changes past reports' tag column. The confirmation page states the count to make this visible.
- The tag list is unpaginated; ten tags per sale and hand-typed names keep it small, so no paging is added.
