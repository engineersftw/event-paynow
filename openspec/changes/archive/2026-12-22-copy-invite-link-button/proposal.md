## Why

After a shopkeeper creates an invite link in Store settings, the link sits in a read-only text box. On a phone, selecting and copying a 70-character link from that box is fiddly, and a partial selection gives the recipient a broken link. A Copy button makes sharing the link one tap.

## What Changes

- Add a Copy button next to the invite link in Store settings. Tapping it copies the full link to the clipboard and shows a short "Copied" confirmation.
- If the browser refuses the copy, the link text is selected so the shopkeeper can copy it by hand, and the button says so.
- The button appears only when scripting works. Without it, the read-only box stays as it is today.
- English, Simplified Chinese, Malay and Tamil wording.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos`: the invite link on Store settings can be copied with one tap.

## Impact

- `apps/pos/src/view.ts` (`inviteSection`, the stylesheet), `apps/pos/src/locale.ts` (four languages) and `apps/pos/src/app.ts` (`POST /shop/invite` response needs a script nonce in its CSP).
- Tests for the button, the copy and its fallback, the CSP and the four languages. `apps/pos/README.md`.
- No migration, no new request, no new dependency. The link is never logged or sent anywhere; it stays in the page and the clipboard.
