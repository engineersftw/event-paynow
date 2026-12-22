## Why

Two things get in the way of sharing a shop invitation.

1. After "Create invite link", the Store settings page reloads from the top and the new link sits far down the page, below the store form and Tags. The shopkeeper has to hunt for it, and the link cannot be shown again later.
2. Pasting the invite link into Telegram or WhatsApp shows no preview. The link currently answers a preview crawler with a redirect to a page that needs a cookie, so the crawler gets a 404 and shows a bare URL, which looks suspicious next to the "share privately" advice.

## What Changes

- "Create invite link" now shows the new link on its own page: heading, the link, the Copy button, the 24-hour and one-use note, and a link back to Store settings. The link is shown once, as today, and the page says so.
- `/invite/open?token=…` answers with a normal page instead of a redirect, with Open Graph and Twitter card tags, so chat apps show a preview with the PayNow POS name, a generic "You are invited to join a shop" line and the existing social image. The page still stores the token in the cookie and sends people on to the invitation without a click.
- The preview never names the shop and never contains the token. English, Simplified Chinese, Malay and Tamil wording.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos`: invite link creation shows the link on its own page, and the invite link address returns a previewable page.

## Impact

- `apps/pos/src/app.ts` (`POST /shop/invite`, `GET /invite/open`), `apps/pos/src/view.ts` (a new standalone page, `landingMetadata` made reusable, remove the link block from `inviteSection`), `apps/pos/src/locale.ts` (four languages).
- Tests: the invite flow, Copy button tests, a metadata test, and the redirect-after-open behaviour. `apps/pos/README.md`.
- No migration, no new dependency, no new image. Links already shared keep working.
