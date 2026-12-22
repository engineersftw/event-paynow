# Tasks

## 1. Invite link page

- [x] 1.1 Add English, Simplified Chinese, Malay and Tamil wording for the link page (heading, "shown once" note, back link, preview title and description) to `locale.ts`.
- [x] 1.2 Render the new link on its own page from `POST /shop/invite` (link, Copy button and script from the previous change, one-use note, back link to Store settings) and remove the link block from `inviteSection` and the nonce from the Store settings response.

## 2. Previewable open page

- [x] 2.1 Make `landingMetadata` reusable (description, alt and path as inputs) and answer `GET /invite/open?token=…` with a 200 page carrying Open Graph and Twitter tags, the cookie, a meta refresh and a visible Continue link, with no shop name and no token in the tags.

## 3. Tests and documentation

- [x] 3.1 Update the invite and Copy button tests for the new page. Test that a cookie-less request to a valid link gets 200 with the tags, no token or shop name in the HTML head, and leaves the invitation redeemable. Test a browser reaching the invitation page, and the link page at 320 px with Extra large text in all four languages.
- [x] 3.2 Update the POS README. Run the POS build, Biome and the PostgreSQL-backed suite.
