# Proposal

## Why

Visitors to PayNow POS see a Google sign-in prompt before they can learn what it does. A public landing page and a recognizable social preview will give shopkeepers enough context to try the app or share it.

## What Changes

- Use the approved plum scan-and-check logo in the POS header and derive a browser tab icon from its mark.
- Show a public landing page at the home URL when signed out, with a prominent Google sign-in button. Explain how a shopkeeper enters an amount, shows a PayNow QR and manually marks the payment as received after checking their bank. Describe shop reporting where enabled.
- Present the landing page in English and Simplified Chinese. Returning shopkeepers with an active session continue to open checkout or their existing shop selection or setup flow from the home URL.
- Add server-rendered Open Graph metadata, a canonical URL and a branded social preview image for sharing the home URL.

## Capabilities

### New Capabilities

### Modified Capabilities

- `paynow-pos` gains public product information, consistent branding and social previews on the POS origin.

## Impact

The change affects the standalone POS Express app, its shared layout and language copy, its release assets and its POS tests. Public preview URLs use the existing `POS_ORIGIN` setting.
