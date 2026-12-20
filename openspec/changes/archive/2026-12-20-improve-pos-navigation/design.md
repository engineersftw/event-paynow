# Design

## Context

The POS serves HTML from `apps/pos/src/view.ts` under a CSP with `default-src 'none'` and no scripts on normal pages, so every control is a link or a form post. Header controls come from `page()`. Shared shops (`POS_SHARED_SHOPS=true`) add `shop_members`, `shop_invitations`, the switcher and `writeInShop`, which locks the session's active shop before a write. Accounts hold only Google `issuer` and `subject`; sign-in asks for the `openid` scope. See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:**
- A compact header that fits 320 px without wrapping into several rows.
- Staff management in one place, Store settings.

**Non-Goals:**
- Roles or permissions: all members stay equal.
- Listing or revoking pending invite links.
- Any client-side script.

## Decisions

1. **Language dropdown with `<details>`/`<summary>`, no JavaScript.** The summary shows a globe SVG and `EN` or `中`; the panel holds the existing language form with two buttons. Alternative: a `<select>` that submits on change. Rejected because it needs a script under this CSP or an extra Apply button. The globe is an inline SVG (CSP allows no external images beyond `'self'`, inline SVG needs none).
2. **Shop name plain, "Switch shop" separate.** In the header the name becomes a `<span>`. Next to it a link with a swap icon and the existing `switchShop` text goes to `/shops`. The control is shown whenever shared shops are on and a shop is active, including users with a single shop, because they may also create another shop from that page.
3. **Shop list as buttons.** Each shop stays a POST form but gets a full-width `.button`-style button, 44 px minimum height, with a gap between forms; the active shop keeps `aria-current`.
4. **Invite moves into Store settings.** `/shop/invite` GET and POST are removed from the header; the create-link form is rendered inside `storePage` below the shopkeeper list, and the POST re-renders `/store` with the link. The old `/shop/invite` GET redirects to `/store` so bookmarks work. `inviteMember` copy is kept.
5. **Show name and email: new `name` and `email` columns on `accounts`.** Nullable `text`, added by one backward-compatible migration (the migrate job runs before deploy). `identity.identify` returns them from the ID token claims; sign-in requests `openid profile email`. `repository.account()` upserts them on every sign-in. Members who have not signed in since show as "Shopkeeper". Alternative: the user's choice was to show them, so no opaque ids. Privacy: only members of the same shop see them.
6. **Remove and leave are one repository method.** `removeMember(actor, shop, target)` runs in one transaction under `writeInShop`: confirm the actor is a member, lock the membership rows of the shop, refuse if the delete would leave zero members, delete the `shop_members` row, and null `active_shop_id` on that account's sessions pointing at the shop. Leaving is `target = actor`. The last-member check is therefore atomic under concurrent removals. Alternative: delete the sessions of the removed account. Rejected as too harsh; nulling the active shop sends them to their next shop.
7. **Confirmation without script.** Remove and Leave open `GET /store/members/:account/remove` (a confirmation page with a POST form and Cancel link), like the existing void confirmation. The POST carries the `shop` hidden field (`matchesShop`) and the target account id (a UUID checked with `uuidPattern`).
8. **Payments keep history.** `payments.received_by` references `shop_members` through `payments_shop_receiver_fkey`, so deleting a membership would fail or lose that link. The migration must drop that composite foreign key (keeping `received_by` → `accounts`) so removal does not touch payments.

## Risks / Trade-offs

- [Removing a member who is mid-checkout] → their next write fails through `lockActiveShop` with the existing "shop changed" error.
- [Dropping `payments_shop_receiver_fkey` loses a DB-level guarantee that the receiver was a member] → the app still sets `received_by` only for the actor after the membership check; keep the `accounts` foreign key.
- [More Google scopes change the consent screen] → documented in the README; existing sessions keep working, details fill in at next sign-in.
- [Storing email] → treated as personal data, shown only to shop members and never put in logs or payment pages.

## Migration Plan

One Drizzle migration: add `accounts.name`, `accounts.email` and `shop_members.joined_at` (all nullable; existing members keep an unknown join date, new rows default to now) and drop `payments_shop_receiver_fkey`. Both are safe for the running version. Roll back the app by redeploying the previous build; the new columns are ignored.
