## Context

`POST /shop/invite` renders Store settings with the link in `<input id="invite-link" readonly>` (`inviteSection` in `view.ts`). Pages other than checkout carry the CSP `default-src 'none'; style-src 'self'; ...` with no `script-src`, so inline handlers and scripts are blocked. The invite landing page already adds a per-response nonce for its own inline script.

## Decisions

- **Small nonce-authorized inline script.** The response of `POST /shop/invite` is the only page with a link, so only it gets `script-src 'nonce-…'` (via the existing `checkoutNonce`-style header, without `connect-src`, since nothing is fetched). No static asset and no change to the policy of any other page.
- **Button is added by script.** The server renders only the input. The script inserts the Copy button and a `role="status"` line after it, so no-script users see no dead button. `inviteSection` takes an optional nonce and the markup carries the localized labels as `data-` attributes, so the script contains no wording.
- **Copy with `navigator.clipboard.writeText(input.value)`.** The page is served over HTTPS, so the API is available. On rejection or absence, call `input.select()` and show the "copy it manually" message. No `execCommand` fallback: it is deprecated and the selected text already covers the failure.
- **Value comes from the input**, not from the script text, so the link is not duplicated in the markup and cannot be altered by the script's source.
- **Feedback.** The status line text changes to "Copied" and clears after a few seconds; it is `role="status"` so it is announced. The button keeps its label.
- **Layout.** The input and button sit on one row when there is room and stack at narrow widths using the existing form styles; no horizontal scroll at 320 px with Extra large text.
- **Wording** (en, zh-Hans, ms, ta): `copyLink`, `linkCopied`, `copyLinkManually`.

## Risks / Trade-offs

- Browsers can refuse clipboard writes (permissions, older in-app browsers). The selection fallback covers it, and the link is never worse off than today.
- The page now allows one nonce-protected inline script. The nonce is random per response, and the script reads no user input.
