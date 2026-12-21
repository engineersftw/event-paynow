# Proposal

## Why

At the counter, creating a sale and marking it received each submit a form and redirect the browser to fetch a new page. Keeping checkout loaded and returning the updated view directly can make that repeated flow feel faster and remove a round trip from successful submissions.

## What Changes

- Introduce single-page navigation for signed-in checkout, Recent payments links, and payment details. Keep the header and app frame mounted during the normal sale flow.
- Show immediate progress when generating a PayNow QR, recording Cash, or marking a payment received. Display the server-confirmed result in the same response.
- Keep existing URLs, refresh and browser history working. Preserve the normal form flow for browsers without JavaScript.
- Compare the new and existing flows on a tablet under simulated mobile latency, measuring checkout actions and QR readiness separately.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `paynow-pos` adds in-place navigation, sale updates and recovery behavior to the signed-in counter flow.

## Impact

Affects the POS Express handlers, server-rendered views, checkout browser script, localization, and browser tests. The first release covers checkout and payment details. Settings, reports, account flows and payment edit and void actions continue through the existing pages.
