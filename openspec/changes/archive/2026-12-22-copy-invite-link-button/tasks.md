# Tasks

## 1. Copy button

- [x] 1.1 Add `copyLink`, `linkCopied` and `copyLinkManually` to `locale.ts` in English, Simplified Chinese, Malay and Tamil.
- [x] 1.2 Give `POST /shop/invite` a response CSP with a per-response script nonce (no `connect-src`), pass the nonce to `storePage` and `inviteSection`, and add the inline script that inserts the Copy button and status line, copies `#invite-link` with `navigator.clipboard.writeText`, and on failure selects the link and shows the manual-copy message. Add the button and status styles.

## 2. Tests and documentation

- [x] 2.1 Test that the invite response carries a script nonce in its CSP and only that page does, that the link is still in the read-only input, and that every language has the labels. Add a Chromium test that grants clipboard permission, taps Copy and reads the link back, one with the clipboard refused that finds the link selected and the manual message, and one at 320 px with Extra large text for no sideways scroll.
- [x] 2.2 Update the POS README. Run the POS build, Biome and the PostgreSQL-backed suite.
