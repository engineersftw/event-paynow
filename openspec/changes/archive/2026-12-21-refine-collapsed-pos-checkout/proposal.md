# Proposal

## Why

Collapsed checkout still shows a white header strip and a text control. The New sale card also uses the shared card padding, which leaves less vertical room for sale entry.

## What Changes

- Remove the white header strip, divider, and reserved header row when checkout navigation is collapsed.
- Show an icon-only control in the top-right corner of checkout to restore navigation. Keep its localized accessible name and support touch and keyboard.
- Reduce vertical padding in the New sale card in both header states while keeping its horizontal spacing.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos` refines checkout header collapse and New sale card spacing.

## Impact

Affects the signed-in checkout template, stylesheet, browser tests, and POS guide.
