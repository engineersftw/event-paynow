<p align="center"><img src="web/public/logo.png" alt="event-paynow bot logo" width="96" height="96"></p>

# Event-PayNow Bot

A Telegram bot on Cloudflare Workers that generates SGQR PayNow QR codes for collecting payments, tracks receipts, and supports paybacks.

## Features

- **Event-based payments**: Create events with a shared PayNow payee; generate payment QRs per event
- **Payer details**: `/start` takes the payer's PayNow proxy (required) and a display name (optional), then shows a Confirm/Cancel summary before anything is created
- **SGQR PayNow QR codes**: EMVCo-compliant payloads with CRC16 checksum, rendered as images (sent to Telegram as PNG) with the payment details printed below the QR (names only, never PayNow numbers)
- **Payment tracking**: List payments; mark received or void a pending request from the QR message; view details with payback history; per-payment amounts and event totals are net of **sent** paybacks, with the paid-back total shown (in the bot and on the web page)
- **Payback support**: Bounded paybacks (pending + sent cannot exceed the original payment) with an SGQR QR for the payer; confirm a payback as sent or cancel it; the stored payer is proposed as the recipient and can be changed per payback
- **Chat admins act on any payment**: administrators of an event's chat can view, receive, void, pay back and mark paybacks sent/cancelled on payments they did not create (checked live with `getChatMember`), and `/payments` shows them every payment of the event; ordinary members keep owner-only access
- **Audit**: who received/voided a payment and who created/sent/cancelled a payback is recorded (Telegram user ids) for bot and web actions
- **Names in messages**: Captions and status lines show `Payer: <name>` / `To: <name>`, never a PayNow number
- **Web pages**: the landing page and the payment pages carry Open Graph and Twitter card tags (title, description, image) so shared links get a proper preview; payment pages name the event ("Pay for <event>"); every page carries a small two-line attribution footer ("Built by Michael Cheng & Claude Code AI." then "Open Source with ❤️.", linking to LinkedIn and this repository; edit `LINKEDIN_URL` / `REPO_URL` in `src/web/page.ts`); the site root is a public landing page with an Add-the-bot-on-Telegram button and a click-to-play YouTube explainer video (nothing is requested from YouTube until the visitor clicks; change the video id in `EXPLAINER_VIDEO_ID` in `src/web/page.ts`); `/web_admin` links chat admins to an event management page; each event also has a shareable `/pay/<event-ref>` page where anyone (no sign-in needed) can create their own payment request and see its QR inline; signing in with Telegram adds a private Telegram copy and a history of their requests. Admins can scan an attendee's payment QR from the event page to check them in (and mark received or pay back from the same result)
- **Inline buttons**: Confirm/cancel via buttons, action buttons on QR photos, paginated lists; double taps and racing taps resolve to one winner
- **Conversation state**: Per-chat Durable Objects with 10-minute idle expiry
- **Automatic deploys**: GitHub Actions deploys the Worker and Pages from `main` when their files change
- **Two-pool testing**: Node pool for runtime-agnostic core, Workers pool for D1/DO integration

## Using the bot

Add the bot to your event's Telegram group (or chat with it directly) and use these steps. Type `/help` in Telegram for the command list.

**Organiser (chat admin)**

1. `/init`: give the event a name, the PayNow payee (mobile number or UEN), an optional default amount and an optional event website link, then Confirm. The link is shown on the admin and payment pages.
2. Share the event's payment page: `/web_payment` gives the link to `/pay/<event-ref>`. Anyone can open it, enter their details and get their own PayNow QR (no sign-in needed).
3. Or issue a QR yourself with `/start`: pick the event, enter the payer's PayNow number and optional name, the amount, then Confirm. The QR is posted in the chat.
4. Tap **✓ Received** on the QR message once the money arrives (or **✖ Void** to cancel a pending request). `/payments` lists everything and shows totals.
5. `/payback` (or the Payback button on a received payment) makes a QR to refund the payer; tap **✓ Sent** when done.
6. `/web_admin` opens the event's web page (as a Telegram Mini App when set up, or in the browser): search payments, mark received/void, pay back, and **Check-In** attendees by scanning their QR or tapping Check-In on their row.
7. `/edit_event` changes the name, payee, default amount, website link or **Form fields**: the details the payment page asks each payer for (Full name, Email, and up to three custom text fields you name, all required once on; `/init` shows the first two as switches on its confirmation). The details are stored with the payment, never shown in lists, QR captions or chat, and downloaded by chat admins with **Download CSV** on the event page (browser or Mini App). The database migration `0005` adds the columns; `/end_event` closes the event.

**Payer / attendee**

- Pay by scanning the QR in your banking app (PayNow).
- **Keep the QR**: it is your proof of payment and is scanned at the door for check-in.
- Commands you start (`/start`, `/payback`) only continue for you; `/cancel` abandons the current step.

## Stack

- TypeScript on Cloudflare Workers (webhook transport)
- grammY (Telegram Bot framework)
- D1 (serverless SQLite) for persistence
- Durable Objects for per-chat conversation state
- Drizzle ORM for database access
- Pure-JS QR rendering (qrcode-generator + custom BMP builder)
- Cloudflare Pages + Pages Functions for the web admin page
- Biome for lint + format

## Quick Start

### Prerequisites

1. Cloudflare account with Workers paid plan ($5/month)
2. Telegram bot token from [@BotFather](https://t.me/BotFather)
3. Node.js 22+ and npm

### 1. Clone and install

```bash
git clone https://github.com/engineersftw/event-paynow.git
cd event-paynow
npm install
```

### 2. Cloudflare setup

```bash
# Authenticate with Cloudflare
npx wrangler login

# Create D1 database
npx wrangler d1 create paynow-db
# Note the database_id from output, update wrangler.toml

# Apply database migrations
npx wrangler d1 migrations apply paynow-db --remote

# Set secrets
npx wrangler secret put TELEGRAM_BOT_TOKEN
# Paste your bot token when prompted

npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
# Paste a random hex string (e.g., openssl rand -hex 16)
```

### 3. BotFather setup

Message [@BotFather](https://t.me/BotFather) in Telegram:

1. `/newbot` → create bot, note the token
2. `/mybots` → your bot → Bot Settings → Commands → paste:
   ```
   init - Create a new event
   start - Create a payment QR
   payments - List events and payments
   payback - Pay back a received payment
   web_admin - Open the web page for an event
   web_payment - Open the payment page for an event
   edit_event - Change an event's name, payee, amount or website
   end_event - Close an event
   cancel - Cancel current conversation
   help - Show help
   ping - Health check
   ```

### 4. Deploy

```bash
npm run deploy
```

Later deploys happen automatically from `main` (see [Deployment](#deployment)); run this by hand only for the first deploy.

### 5. Set webhook

```bash
curl -X POST "https://api.telegram.org/bot<TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://<worker>.<subdomain>.workers.dev/webhook","secret_token":"<TELEGRAM_WEBHOOK_SECRET>"}'
```

### 6. Verify

Open Telegram, message your bot:
- `/ping` → should reply "pong 🏓"
- `/help` → should show the command list
- `/init` → create your first event

## Simple_PayNow_Bot (optional second bot)

A QR-only bot served by the same Worker at `POST /webhook/simple`: in a private chat, `/start` asks for the payee (mobile or UEN), an optional amount (Skip leaves it to the payer; if given, it asks whether the payer may change it) and an optional description (up to 25 characters), then shows a summary of everything entered with Confirm / Cancel; the PayNow QR is made only after Confirm. It stores no payee, amount, description or identity (answers sit in the chat's Durable Object under `simple-<id>` for at most 10 minutes); a tap on a button of a request that is no longer open (finished, cancelled or timed out) gets a popup saying so and to send `/start`, and the buttons go, while typed text with no request open gets one hint and never prints the payee number on the QR or caption; the only thing it records is an anonymous count per day (table `usage_counters`: QRs made, and whether the amount was skipped, fixed or changeable by the payer). Until configured, the route answers 404.

```bash
# 1. BotFather: /newbot -> Simple_PayNow_Bot; commands: start - Make a PayNow QR, cancel - Stop, help - How it works
# 2. Secrets (SIMPLE_BOT_USERNAME is a var in wrangler.toml), then redeploy the Worker
npx wrangler secret put SIMPLE_BOT_TOKEN
npx wrangler secret put SIMPLE_WEBHOOK_SECRET      # e.g. openssl rand -hex 16
# 3. Point the new bot at its own route
curl -X POST "https://api.telegram.org/bot<SIMPLE_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://<worker>.<subdomain>.workers.dev/webhook/simple","secret_token":"<SIMPLE_WEBHOOK_SECRET>"}'
```

## Split_PayNow_Bot (optional third bot)

A bill splitter served by the same Worker at `POST /webhook/split`. `/split_even` (an even split) and `/split_custom` (custom amounts) ask first for the payee (mobile or UEN), then the bill total, then an optional description (up to 25 characters; a receipt's merchant name is used when you skip, and every QR carries it), then the number of people or the list of amounts (`/split` was renamed `/split_even` and no longer answers; `/start` shows the commands), shows a summary with Confirm / Cancel, and then posts the PayNow QRs (fixed amounts) in the chat, one per distinct amount with the names it is for, yours included. `/split_even` asks how many people share the bill and sends one QR for one share. `/split_custom` takes a list, one person per line (`Ann 40`, `Bob 25.50`; up to 20 people, you are not listed); a list over the bill is rejected, and a list under it asks whether to split the leftover evenly between the people listed or leave it out (you cover it). It sends one QR per distinct amount, labelled with the names that owe it. The summary has **Confirm**, **✏️ Amend** and **Cancel**: Amend lets you change the total, the split details (number of people, or the list), the payee or the description, asks only that question (with Keep as is), and shows a new summary; if the change breaks another answer (for example a smaller total than the list) it asks for that answer again. You can also **edit a message you sent** and the bot re-reads it; Telegram may not deliver edits made in groups while bot privacy mode is on, so use Amend there, and if you set `allowed_updates` on the webhook yourself, keep `edited_message` in it. Only the latest summary can be confirmed. The share is rounded up to the next cent so the payer is never short; the summary shows any small over-collection. In a group it offers the group's member count (minus the bot) as a "Split by N" button; you can always type another number. Only the person who started the split can answer, and each question is a reply prompt, so group privacy mode can stay on. The payee number is never on the QR or caption, and the group summary shows only its last four characters; the bot deletes the message with the number if it may, otherwise the number stays in the group history, so use a private chat if that matters. In a custom list you can **@ mention** people (`@ann 40`, or a mention picked from the member list for someone without a username): a mention is just a name: on Confirm their QR is posted in the chat like everyone else's, and nothing is sent by direct message. **What the bot keeps:** a split's answers sit in the chat's Durable Object under `split-<id>` until the split ends or after 30 minutes without an answer (an hour while items are claimed); and a QR waiting in the send queue (it includes the payee inside the QR data) only until it is posted or given up. The bot does not remember usernames or user ids, and there is no `/forget`. Equal splits and splits without mentions keep nothing.

**How photos and voice notes are read.** A receipt photo or a voice note starts a Cloudflare Workflow (`split-ai`, binding `SPLIT_AI_WORKFLOW`, class `SplitAiWorkflow`) and the update returns at once, so a slow model is not cut off by the 30 seconds Cloudflare gives a background update. The `read` step downloads the file by its Telegram file id, calls Workers AI and checks the answer (2 minutes at most, 2 retries with backoff) and leaves the result in the chat's Durable Object, returning only a status; the `deliver` step shows it through the same code as before, but only if the conversation still waits for that job (not cancelled, not replaced by a newer photo, same step), otherwise the result is dropped and the "Reading…" notice removed. The Workflow's parameters hold ids only (chat, user, message, file and job ids): the photo, the audio, the scan and the heard text never pass through it. If the Workflow is missing (local dev, tests) or cannot be started, the update reads inline as before. Workflows are part of the Workers Paid plan.

**How the QRs are posted.** On Confirm (and on Get my QR) each QR goes on a Cloudflare Queue (`split-qr-sends`, binding `SPLIT_QR_QUEUE`) as its own message, and the same Worker's queue consumer renders and posts it, so a split with many amounts is never cut off by the 30 seconds Cloudflare gives a background update. QRs may arrive in any order. A QR Telegram refuses for a moment is tried again (after a 429 it waits as long as Telegram asks; otherwise 2, 4, 8, 16 seconds; 5 attempts in all); when it still fails, the chat is told which QR (amount and names) was not sent. If the bot was removed from the chat it stops at once. A queued message holds the QR data, payee included, only until it is posted or given up, and is never logged. Without the queue (local dev, tests) or if queueing fails, the bot posts directly as before, stopping after 20 seconds and naming the QRs it could not send. Queues are part of the Workers Paid plan (about three operations per QR).

**Edit claims in a Mini App.** When everyone claims their own items in a group, the claim message can carry an **Edit in app** button that opens a Telegram Mini App for the organiser: every item and person on one screen, to add or remove people (or everyone listed, in one tap), add someone by name or `@username`, share an item N ways (the control stays hidden until asked for) or remove all claims and **Done** at the bottom closes the claiming with the same result as Done on the claim message in the chat (which stays, for splits where the members claim and the organiser works from the chat); the app then closes itself, because the unclaimed-items question or the summary is in the chat (members keep the chat buttons). The Worker serves the page at `/split-app` and its JSON interface under `/split-app/api/`; each call carries Telegram's signed launch data, which the Worker checks with the Split bot's token before serving only the organiser of that chat's open claiming. It reads and writes the claims in the chat's Durable Object and keeps nothing else. It is off (no button, 404 routes) until `SPLIT_APP_NAME` is set; setup is in the Split bot steps below.

**Receipt scan.** `/split_receipt` (or a photo sent when the bot asks for the total) reads a receipt photo with a Workers AI vision model: items, service charge, GST, discount and total. The bot shows what it read and asks you to reconcile any difference before offering **Use this**; you can add missing items or correct an item price, GST, service charge, discount or total, or choose **Send another photo** or **Type the total instead**; then you say who had what in one message (`1,3 Ann`, `2 Ann, Bob`, `4 me`, `5 all`; names or @mentions; `me` is you, and your share gets a QR too). Each person pays their items plus a share of the service charge, GST and any discount in proportion, and every amount is rounded up to the next cent, so the amounts can add up to a few cents more than the receipt total (the summary shows each rounded amount as `SGD 26.98 (rounded up from SGD 26.976)` and says how many cents over the total they add up to; people with the same items always pay the same); the rest is the custom split above (payee, summary with Amend, one QR per amount posted in the chat). Amend offers Items. The bot does not ask whether the payee is you: your own amount (your items, or the remainder you left out of a custom list) always gets a QR, posted in the chat with your first name and merged with anyone who owes the same amount (in an equal split the shared QR already covers you; if you are the payee, ignore yours). The photo is read in memory and is never stored or logged; the scan sits in the chat's conversation state until the split ends or after 30 minutes without an answer (an hour while items are claimed). Items you leave out of the assignment are not an error: the bot asks whether to **split them evenly** between the people named or **leave them out** (you cover them, as with a custom list's remainder). Vision models misread receipts, so always check the review: when the items and identified adjustments fall short of the total, the review says how much looks missing and offers **➕ Add a missing item**, where you send the missing item(s) as `name price` lines or tap **Add as one line** for an "Unread items" line of exactly the missing amount; added items go at the end, so the numbers do not change. Setup: the `[ai]` binding and `RECEIPT_MODEL` var in `wrangler.toml` (default `@cf/meta/llama-4-scout-17b-16e-instruct`; Workers AI usage is metered by Cloudflare). The photo is sent as an image part of the user message (checked live: Llama 3.2's tutorial shape, an `image` field beside `messages`, is refused with error 3030). Models differ a lot on real receipts: on a photographed 10-item receipt, Llama 3.2 11B (about 11 neurons a scan) missed one or two items in every run, while Llama 4 Scout (about 69 neurons, about 8 s) and Mistral Small 3.1 (about 73 neurons) found all ten; Gemma 4 returned nothing usable. Check a different model with real receipts before relying on it. Until configured, the route answers 404. Items are assigned in one message, either as `1,3 Ann` lines or as a pasted list: copy the items the bot printed, put a name (`Sam`, `@benjamin`, `Ann, Bob`, `me`, `All:`) above each group and send it back (items are matched by number, so names and prices after it can be edited; an item under two names is shared). After **Use this** the bot asks how to share out the items, with a button each: **I'll type who had what**, **Say it with a voice note** (when Workers AI is configured, in private chats and groups) and, in a group, **Let everyone claim their items**. Without voice, a private chat goes straight to typing as before. A **voice note** works as well as typing: the organiser can say who had which item (sending one while the menu is showing counts as choosing it, and **Type instead** goes back to typing; Amend → Items shows the menu again) ("crab and beer are Ann's, rice is mine"). Workers AI speech-to-text (`VOICE_MODEL`, default `@cf/openai/whisper-large-v3-turbo`) writes the words, the same Llama as the receipt scan turns them into the typed lines, and the bot shows what it heard and the lines with **Use these lines**; nothing is applied until that tap, and the lines go through the same check as typed text. To correct, send another voice note or type the lines. At most 60 seconds and 1 MB, only from the organiser at that step; the audio and the heard text are never stored or logged. Whisper can invent words from silence or noise, which is why the confirmation exists. **Group claiming.** In a group, after **Use this** the bot asks whether you will type who had what or let everyone claim: it posts the numbered items with one button each, and any member taps the items they had (tap again to take one back; an item claimed by several people is split equally, up to 20 people). Only the organiser taps **Done**, which needs someone else to have claimed something; items nobody claimed go through the same choice as left-out items (split evenly between those who claimed, or the organiser covers them) or **Keep claiming**. Claimers are identified by their Telegram account, so their QR is posted in the chat like everyone else's; anonymous group admins appear as one account and cannot claim separately. Claiming keeps the conversation open for one hour after the last tap (other steps: thirty minutes), and simultaneous taps are all kept. **The organiser in the chat.** The organiser's tap on an item claims it for them, like any member's (a second tap takes it back). Changing what other people hold is done in the Mini App above: add or remove a person, add someone by name or `@username` (a plain name gets the shared chat QR), share an item N ways (each claimer takes one share, claims stop when all are held, and unfilled shares go through the unclaimed-items choice) or remove all claims. A split without the Mini App configured has no way to do this in the chat; use the typed or voice assignment instead. **Early QR.** A member who holds items can tap **Get my QR** on the claim message to pay straight away, without waiting for Done: the QR is posted in the chat with their name and the description. The amount is their items (an item shared N ways costs one share) plus their share of the service charge, GST and discount in proportion to the receipt's total of all items, rounded up to the cent like every share, so it does not depend on what others claim. Taking it **locks** their items: nobody, the organiser's menu included, can change them, and the member cannot claim more. At Done the locked amounts are used as sent (marked "QR already sent"), unclaimed items are not shared with them, and they are not sent a second QR. People the organiser typed by name have no Telegram account, so they cannot take one early.

```bash
# 1. BotFather: /newbot -> Split_PayNow_Bot; commands: split_even - Split a bill evenly and make a PayNow QR, split_custom - Split a bill with custom amounts, split_receipt - Split a bill from a receipt photo, cancel - Stop, help - How it works
# 2. Secrets (SPLIT_BOT_USERNAME is a var in wrangler.toml), then redeploy the Worker
npx wrangler queues create split-qr-sends            # once: the queue that posts each QR (the deploy workflow also creates it)
npx wrangler secret put SPLIT_BOT_TOKEN
npx wrangler secret put SPLIT_WEBHOOK_SECRET       # e.g. openssl rand -hex 16
# 2b. Optional Mini App for the claim organiser: BotFather /newapp for the Split bot, web app URL
#     https://<worker>.<subdomain>.workers.dev/split-app, a short name and a 640x360 picture;
#     then set SPLIT_APP_NAME = "<short name>" in wrangler.toml and redeploy
# 3. Point the bot at its own route
curl -X POST "https://api.telegram.org/bot<SPLIT_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://<worker>.<subdomain>.workers.dev/webhook/split","secret_token":"<SPLIT_WEBHOOK_SECRET>"}'
```

## Explainer video

`npm run video` renders a ~76 s, captioned, silent explainer video (Event Organizer chapter, then Attendee chapter) to `out/explainer/` (gitignored, so it is never committed): `explainer.mp4` (1920x1080 H.264), `poster.png`, `captions.srt` (upload it to YouTube for real captions) and `transcript.txt` (for the video description). It needs Playwright's Chromium and ffmpeg and takes about 80 seconds. The scenes are `scripts/explainer/scenes.html` and the caption text is `scripts/explainer/captions.json`; edit them and re-run when the bot changes. A test checks that every command named in the captions is in the bot's `/help` text. All names and the sample QR are fictional.

The video has a quiet music bed (about -23 LUFS, 2 s fade in, 3 s fade out): a slice of "Calm Pill 1 - Still Habitat" by Alaeddin Hallak, published on the Internet Archive under the CC0 1.0 dedication. `scripts/explainer/music.json` records the title, creator, source page, file URL, licence URL and start offset; edit it to use another CC0 track. The audio is never committed: the script fetches just the needed slice into `out/explainer/.music-cache/` the first time (needs network access to archive.org). `npm run video -- --silent` builds without music; if the fetch fails the build stops with a message instead of writing a silent video. `transcript.txt` ends with a music credit line for the YouTube description.

## Usage stats

Authorized users can send the hidden `/stats` command to Event PayNow Bot in a **private chat** (it is not in `/help` or the BotFather list; anyone else, and any group, gets no reply). It shows events (total, open, closed, last 7 and 30 days, different chats), QR codes / payment requests (total, last 7 and 30 days, by status, how many came from the public payment page without sign-in), SGD received, check-ins, paybacks, and Simple_PayNow_Bot's QR count with the share of QRs where the amount was skipped, fixed or changeable by the payer. It is all numbers: no names, PayNow numbers or references. The same authorized users can also send `/stats` to **Split_PayNow_Bot** (private chat only, silent for everyone else, not in its `/help` or BotFather list): splits confirmed (total, last 7 and 30 days; equal, custom and receipt; private chats and groups; QR codes posted in the chat, receipt scans read and failed). Those figures are anonymous daily counters in `usage_counters` that started counting when the report was added (no history), plus two live counts. The event bot's figures are computed from the existing database records; the simple bot's come from the anonymous daily counters (counts start when the counters were added, and cancelled or unconfirmed conversations are not counted).

Authorized users are a comma-separated list of Telegram user ids in a Worker secret (find an id by messaging a bot such as @userinfobot, or from the `from.id` in a webhook update):

```bash
npx wrangler secret put STATS_USER_IDS      # e.g. 123456789, 987654321
npx wrangler deploy                           # the new value is picked up on the next deploy
```

Not covered by `/stats`: landing page visits (turn on Cloudflare Web Analytics for the Pages project in the Cloudflare dashboard: no code, no cookies) and explainer video views (YouTube Studio).

## Social previews

The landing page and every payment page (`/pay/<event>`) carry Open Graph and Twitter card tags in the server-rendered HTML (crawlers do not run scripts): title, description, canonical URL and an image, all built from the origin the page was requested on. A payment page's title is "Pay for <event name>" (HTML-escaped, shortened to 60 characters); an unknown or closed event, or a database error, falls back to generic wording. The private admin page has no preview tags. The image, `web/public/explainer-poster.jpg` (1280x720, about 60 KB), is the explainer video's title frame, also used as the thumbnail of the click-to-play card on the landing page. It is committed (not built by `npm run video`); to recreate it after rebuilding the video: The Split PayNow Bot has its own public page at `/split` (served by the same Pages Function; its own logo `web/public/split-logo.png` and preview image `web/public/split-preview.jpg`, made by `scripts/generate-split-preview.mjs`; the home page links to it). It needs the Pages variable `SPLIT_BOT_USERNAME` (set to `Split_PayNow_Bot` in `web/wrangler.toml`); without it `/split` answers 404 and the home page link is left out. The bot's own Telegram profile picture is set in BotFather (`/setuserpic`).

```bash
ffmpeg -i out/explainer/poster.png -vf scale=1280:720:flags=lanczos -pix_fmt yuvj420p -q:v 3 web/public/explainer-poster.jpg
```

After deploying, check the previews with [Facebook's Sharing Debugger](https://developers.facebook.com/tools/debug/), [LinkedIn's Post Inspector](https://www.linkedin.com/post-inspector/), or by pasting a link into Telegram, WhatsApp or X. Platforms cache previews for days, so use those tools to refresh a link after a change.

## Web pages (admin and payer event pages)

**Check-in at the door.** The event page has a **Check-In** button: it opens the phone camera, reads the attendee's payment
QR (the one from the payer page, `/start` or the admin dialog, which carries the payment reference), shows that payment
with a **Check in** button and the usual actions (mark received or void, pay back), and records the check-in time and
admin once per payment. Pending and received payments can be checked in; voided ones cannot. If the camera is blocked,
type the payment reference instead, or skip the camera: search the attendee's name or reference on the event page and
tap **Check-In** on their row. Payment QR captions and the payer page remind payers to keep their QR for
check-in. QR decoding uses the browser's `BarcodeDetector` when available, else the vendored
[jsQR](https://github.com/cozmo/jsQR) 1.4.0 (Apache-2.0) at `web/public/vendor/jsqr.js`, a minified build of
`node_modules/jsqr/dist/jsQR.js` (`npx esbuild node_modules/jsqr/dist/jsQR.js --minify --outfile=web/public/vendor/jsqr.js`,
then restore the banner comment) loaded only when Check-In is used.

The event page also shows event-wide check-in statistics: **Checked in** and **Not checked in** (one box,
with a paid / pending split underneath). Voided payments are omitted from both counts, regardless of the active search,
filter, or pagination state.

`/web_admin` replies with a link per event to a Cloudflare Pages page (`web/`) that lists every payment
of the event. Admins can create a payment request (payer mobile/UEN, optional name, amount; the QR is shown as a PNG
and posted to the event's chat with Received/Void buttons), mark a pending payment received or void it, pay a
received payment back (amount, optional other recipient, QR as a PNG) and mark a payback sent or cancel it.
Visitors sign in with the
Telegram Login Widget; only the chat's administrators/owner (or the user in a private chat) can use it, and
every change is same-origin and re-checks admin status. Both web pages show the signed-in user's Telegram name with
a Sign out button (it clears the cookies in that browser; sessions are stateless, so a copied cookie stays valid until
it expires after 12 hours).

The admin page has a Pay button that opens the shareable payer link at `/pay/<event-ref>`. Anyone with that link can create a
payment request for themselves with no sign-in, without being an event-chat member or administrator (anonymous requests
are stored with owner `0`, shown to admins like any other, and capped at 300 per event per 10 minutes). Signing in with
Telegram is optional. If the
event has a default amount, the payer page shows it as plain text and uses it as the fixed payable amount. If no
default is configured, the payer enters a required amount. The generated SGQR QR is displayed inline on the page. For signed-in users the
page also lists their earlier requests for the event (tap a pending one to see its QR again), and the bot sends them a
private copy of the QR (no buttons; it needs them to have started the bot, otherwise the page says so). Anonymous
visitors get the QR on the page only. Nothing is posted to the event chat from this flow.

```bash
# 1. Create the Pages project, then set its secrets (D1 binding and BOT_USERNAME come from web/wrangler.toml)
cd web && npx wrangler pages project create event-paynow-web --production-branch main
npx wrangler pages secret put TELEGRAM_BOT_TOKEN --project-name event-paynow-web
npx wrangler pages secret put SESSION_SECRET --project-name event-paynow-web   # e.g. openssl rand -hex 32
cd .. && npm run web:deploy
# 2. BotFather: /setdomain -> choose the bot -> event-paynow-web.pages.dev (the Login Widget needs this)
# 3. Point the bot Worker at the page, then redeploy it
npx wrangler secret put WEB_ADMIN_URL      # https://event-paynow-web.pages.dev
npm run deploy
```

**Optional Mini App.** The event page also opens inside Telegram as a Mini App that signs the admin in from Telegram's
signed launch data (no Login Widget). In BotFather run `/newapp` for the Event bot with the Web App URL
`https://event-paynow-web.pages.dev/mini`, then set the app's short name as `EVENT_APP_NAME` in `wrangler.toml` and
redeploy the Worker. `/web_admin` then gives each event a Mini App button, and a 🌐 browser button (the payer link is
in `/web_payment`); without `EVENT_APP_NAME` each event has the browser button alone, and `/events/<ref>` keeps working in a browser.

Preview deployments cannot sign in (the widget only works on the registered domain).

## Development

### Local development

```bash
npm run dev          # Start wrangler dev server
npm run db:migrate:local  # Apply migrations locally
```

### Testing

```bash
npm test                    # Run all tests (both pools)
npx vitest run --project node      # Node pool only
npx vitest run --project workers   # Workers pool only
npm run test:watch             # Watch mode
```

### Linting & formatting

```bash
npm run check        # Biome lint + format + import verification
npm run check:fix    # Auto-fix safe issues
npm run build        # TypeScript type-check
```

### Database

```bash
npm run db:generate  # Generate migration from schema changes
npm run db:migrate:local  # Apply migrations locally
npx wrangler d1 migrations apply paynow-db --remote  # Apply to production
```

The migration history is one baseline, `drizzle/0000_initial_schema.sql`, plus any later migrations numbered from `0001`. Never rename the baseline: D1 records applied migrations by file name, so a renamed file would be run again on the live database. The status CHECK constraints exist only in the SQL (not in `src/db/schema.ts`), so a hand-written table rebuild must repeat them.

## Project Structure

```
src/
├── worker.ts              # Fetch handler, routing
├── bot.ts                 # grammY bot factory, webhook handler, callback dispatcher
├── simple-bot.ts          # Simple_PayNow_Bot factory + /webhook/simple handler
├── split-bot.ts           # Split_PayNow_Bot factory + /webhook/split handler
├── receipt-reader.ts      # receipt photo -> JSON through Workers AI (behind a ReceiptReader interface)
├── split-ai-job.ts        # shared read of a photo / voice note (inline and in the Workflow) and the job types
├── split-ai-workflow.ts   # SplitAiWorkflow: read step + deliver step for Split_PayNow_Bot
├── env.ts                 # Cloudflare Workers environment bindings
├── index.ts               # Worker entry + ChatSessionDO export
├── access/
│   └── chat-admin.ts      # Chat-admin check via getChatMember (bot and web)
├── split-app/             # Split Mini App for the claim organiser (served by the Worker at /split-app)
│   ├── init-data.ts       # verifies Telegram's signed launch data
│   ├── api.ts             # JSON interface (state, claim) and the page route; organiser only
│   └── page.ts            # the page: one HTML string, CSP with a nonce
├── commands/
│   ├── closed-request.ts  # popup and hints for a dead conversation button / typed text (Simple and Event bots)
│   ├── simple-handler.ts  # Simple_PayNow_Bot conversation (payee → amount → payer-may-change → description → confirm)
│   ├── split-handler.ts   # Split_PayNow_Bot conversation (total → people → payee → description → confirm)
│   ├── split-math.ts      # equal split, rounded up to the cent
│   ├── split-claims.ts    # claim logic shared by the chat and the Mini App (applyClaim, claim message, conditional write)
│   ├── init-handler.ts    # /init — create event (name + payee)
│   ├── start-handler.ts   # /start — create payment QR (event picker → amount → QR)
│   ├── payments-handler.ts # /payments — list events, drill into payments
│   ├── edit-event-handler.ts # /edit_event — edit an open event
│   ├── end-event-handler.ts # /end_event — close event
│   ├── payback-handler.ts  # /payback — payback flow (confirm recipient → amount → QR)
│   ├── payment-callback-handler.ts # Inline button callbacks (received, void, sent, cancel)
│   ├── web-admin-handler.ts # /web_admin — links to the event page
│   └── payer-label.ts     # Name formatting and Markdown escaping for messages
├── db/
│   ├── schema.ts          # Drizzle table definitions (users, events, payments, paybacks)
│   ├── repository.ts      # Infra-neutral interfaces
│   ├── drizzle-repository.ts # D1 implementation
│   └── proxy-validation.ts # Mobile/UEN validation, reference generator
├── sgqr/
│   ├── index.ts           # TLV encoder, CRC16
│   ├── paynow.ts          # PayNow template builder
│   ├── amount.ts          # Amount parsing (integer cents)
│   ├── qr-render.ts       # BMP renderer (Workers) with the detail text band
│   ├── paynow-logo.ts     # PayNow logo mask for the QR center (generated)
│   ├── font-atlas.ts      # Anti-aliased glyph atlas for the QR image text (generated)
│   ├── text-band.ts       # Lays out and draws the text band
│   └── qr-render-node.ts  # PNG renderer (Node, tests)
├── web/
│   ├── handler.ts         # Event page + JSON API + login (used by Pages)
│   └── auth.ts            # Telegram Login verification, signed session cookie
└── worker/
    └── conversation-do.ts # Per-chat Durable Object (FSM, atomic /claim, alarm expiry)

web/                       # Cloudflare Pages project (functions/ delegates to src/web)

drizzle/                   # SQL migrations: one baseline (0000_initial_schema.sql, never rename it) + later ones from 0001

.github/workflows/         # ci.yml (checks + tests), deploy.yml (deploys from main)

test/
├── node/                  # Node-pool tests (runtime-agnostic core)
└── workers/               # Workers-pool tests (D1, DO, integration)

docs/
├── architecture.md        # System architecture
└── testing.md             # Testing strategy

openspec/
├── specs/                 # Main specs (20 capabilities)
└── changes/archive/       # Archived changes
```

## Bot Commands

| Command | Description |
|---|---|
| `/init` | Create a new event (name, PayNow payee, optional default amount that `/start` and the web page suggest, optional website link shown on the web pages) |
| `/start` | Create a payment QR for an event (payer, optional name, amount, confirm) |
| `/payments` | List events and payments with inline buttons |
| `/web_admin` | Links to the admin and payment pages for each event (chat admins) |
| `/web_payment` | Links to the standalone payment page for each event |
| `/edit_event` | Change an open event's name, payee, default amount or website link (chat admins) |
| `/end_event` | Close an event (no new payments) |
| `/payback <ref>` | Pay back a received payment |
| `/cancel` | Cancel current conversation |
| `/help` | Show command list |
| `/ping` | Health check |

## Testing

Two vitest pools:

1. **Node pool** (`test/node/`): Runtime-agnostic core (SGQR, amount parsing, proxy validation, QR rendering)
2. **Workers pool** (`test/workers/`): Worker-runtime integration (D1, DO, webhook, integration)

```bash
npm test                    # Run all tests
npx vitest run --project node      # Node only
npx vitest run --project workers   # Workers only
```

## Deployment

Pushes to `main` deploy through `.github/workflows/deploy.yml`. It diffs the push and deploys only what changed:

| Part | Deployed when these change |
|---|---|
| Worker | `src/` (except `src/web/`), `wrangler.toml`, `package*.json`, `tsconfig.json` |
| Pages | `web/`, `src/{web,db,sgqr,payments,access}/`, `src/commands/payer-label.ts`, `package*.json`, `tsconfig.json` |

Add repo secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit, Cloudflare Pages: Edit, D1: Edit, Queues: Edit, Account Settings: Read) and
`CLOUDFLARE_ACCOUNT_ID`. To deploy both without a code change, use Actions → Deploy → Run workflow.
A change under `drizzle/` also runs `wrangler d1 migrations apply paynow-db --remote` first (job "Apply D1 migrations");
the Worker and Pages deploys wait for it and are skipped if it fails. Migrations therefore have to be backward
compatible (the old code keeps serving until the deploy finishes).

Manual deploys (from `main` only):

```bash
npm run deploy          # Worker
npm run web:deploy      # Pages
npx wrangler tail event-paynow  # Tail logs
```

### Rollback

```bash
npx wrangler deployments rollback
```

## Security

- Webhook secret validation (`X-Telegram-Bot-Api-Secret-Token`) before bot processing
- Per-chat Durable Object isolation for conversation state
- Payment actions are limited to the payment's owner and to administrators of the event's chat (live check, denied when it fails); other queries filter by user ID, and event actions check the event belongs to the chat
- Every payment/payback action records who performed it (audit columns)
- Web admin: Telegram Login data is HMAC-verified and expires after a day, sessions are signed HttpOnly cookies, and viewing requires chat-admin status checked live; the page never exposes PayNow numbers
- All inputs validated before database operations
- Parameterized SQL queries (Drizzle ORM)
- CHECK constraints at database level

## License

Private — not for redistribution.

## Standalone PayNow POS

The storefront POS lives in `pos/`. It uses its own Google OAuth client and PostgreSQL database.
See the [POS deployment guide](pos/README.md) for the deployment checklist.
Run `npm --prefix pos ci`, then `npm --prefix pos run build`. Set `DATABASE_URL`, `POS_ORIGIN`
(for example, `http://localhost:3000`), `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the server
environment. Run `npm --prefix pos run migrate` before `npm --prefix pos start`.

Register `<POS_ORIGIN>/auth/callback` as the Google OAuth redirect URI. Use an HTTPS origin
in deployment and keep the OAuth secret and PostgreSQL connection string in the host's secret
configuration. For deployment, ship the built `pos/dist/` directory, the `pos/migrations/`
directory and the POS package manifest and lockfile. Install the locked production dependencies
at the POS package root. Set `PORT` if the host assigns a port.

To test locally, point `POS_TEST_DATABASE_URL` at a disposable PostgreSQL database whose user can
create schemas. Run `npm --prefix pos exec -- playwright install chromium` once, then
`npm --prefix pos test`. The test suite creates and removes isolated schemas and uses a mocked
Google sign-in. Before rollout, sign in using a dedicated Google client and test store, generate
a small test amount, and verify the payee and amount with a supported banking app. At the
counter, use **Mark as received** after you see the credit in your banking app.
