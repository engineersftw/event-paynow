## Why

The Event PayNow web app ends every page with an attribution footer: who built it and a link to the open-source repository. The POS has no footer, so a shopkeeper or payer cannot see who built it or find the source. The POS was also built with ChatGPT Codex, which the Event footer does not name.

## What Changes

- Add a footer to every page the POS serves: sign-in, checkout, payments, reports, Store settings, shops, invitations, profile and error pages.
- Wording follows the Event web app: "Built by Michael Cheng, Claude Code AI & ChatGPT Codex." and "Open Source with ❤️." The first line links Michael Cheng to his LinkedIn page and the second links Open Source to the repository, both in a new tab with `noopener noreferrer`.
- The footer sits outside the checkout content area, so it stays put during in-place navigation.
- English and Simplified Chinese wording; names and links are the same in both.
- Small, centred, muted text that wraps at 320 px and Extra large text.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos`: every POS page ends with an attribution footer.

## Impact

- `apps/pos/src/view.ts` (the shared `page` function and stylesheet) and `apps/pos/src/locale.ts`.
- Tests for the footer on each page type, both languages, 320 px at Extra large text, and in-place navigation.
- `apps/pos/README.md`. No migration, no script, no new request on load, and the page policy is unchanged.
