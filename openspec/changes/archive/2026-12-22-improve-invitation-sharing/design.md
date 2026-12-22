## Context

`POST /shop/invite` re-renders Store settings with the link in a block at the end of the Shopkeepers section. `GET /invite/open?token=…` currently stores the cookie and answers `303 /invite`. A crawler follows that redirect without the cookie and lands on `/invite`, which answers 404 for a visitor with no invitation cookie, so no preview exists. Only the landing page (`/`) has social tags, built by `landingMetadata` in `view.ts` from `heading.publicOrigin`.

## Decisions

- **Standalone page for the new link.** `POST /shop/invite` renders a small page (heading, link input, Copy button, one-use note, back link to `/store`) instead of Store settings. It reuses the Copy script and styles shipped in `copy-invite-link-button`, and keeps the per-response script nonce. Chosen over scrolling to an anchor because a POST response cannot carry a reliable anchor, and a page that only shows the link is shorter and easier to read on a phone. The Store settings page then shows only the "Create invite link" button, and the link block is removed from `inviteSection`.
- **The link is still shown once.** Only a hash of the token is stored, so the page cannot be reopened. The page says so, and reloading it does not create another link.
- **Previewable open page.** `GET /invite/open?token=…` with a well-formed token stores the cookie and returns `200` with the head tags, a visible "Continue" link to `/invite`, and `<meta http-equiv="refresh" content="0;url=/invite">` so people move on without a tap and without script. Crawlers read the tags and do not follow meta refresh. `Referrer-Policy: no-referrer` stays. The old `#token` landing script and a missing or malformed token keep their current behaviour.
- **Generic metadata, never the shop.** Title "You are invited to join a shop · PayNow POS", description "Sign in with Google to join this shop on PayNow POS." in all four languages, the existing `posPreview` image. No shop name, because the preview is visible to everyone in the chat, and no token in `og:url` (it uses `/invite/open`).
- **`landingMetadata` becomes reusable.** It takes the description, image alt and URL path as inputs, with the landing page passing its current values, so both pages share one implementation.
- **Preview cannot consume.** The open page only sets a cookie; acceptance remains `POST /invite/accept` with a session. This is covered by a test.

## Risks / Trade-offs

- Some apps cache a preview for days. A link created before this change gets its preview once the app refetches it.
- A meta refresh adds a visible flash of the interstitial page. It carries a single short line, and it removes the redirect that broke previews.
- Telegram and WhatsApp preview rendering cannot be tested from here; tests assert the tags and the 200 response only.
