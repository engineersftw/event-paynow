## Why

Shop tags are created only while taking a sale. A typo, a retired label or a duplicate such as "Gift" and "Gifts" stays in the picker and the report filter forever, and shopkeepers cannot prepare labels before a busy day. Store settings should be where a shop's tags are kept tidy.

## What Changes

- Add a **Tags** section to Store settings that lists the shop's tags, each with the number of sales using it.
- Let any member of an active shop add a tag, rename a tag, and delete a tag.
- Renaming keeps every sale linked to the tag and shows the new name everywhere. A name that matches another tag of the shop (ignoring case and spaces) is refused.
- Deleting asks for confirmation on its own page, states how many sales lose the tag, and removes the tag from them. The sales themselves are unchanged.
- Tags can be managed only while the shop is active, like every other write.
- Grant the restricted runtime login the extra rights (update and delete on `shop_tags`) and cover them in the rollout test.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos`: adds tag management to Store settings.

## Impact

- `apps/pos/src/app.ts`: `/store/tags` routes (add, rename, delete confirm and delete).
- `apps/pos/src/repository.ts`: `shopTags`, `addTag`, `renameTag`, `deleteTag`.
- `apps/pos/src/view.ts`, `apps/pos/src/locale.ts`: the Tags section, delete page, English and Simplified Chinese copy.
- `apps/pos/src/runtime-access.ts` and `test/rollout.test.ts`: grants and coverage.
- `apps/pos/README.md` and the `paynow-pos` spec. No migration: `shop_tags` already has the columns and the 40-character check.
