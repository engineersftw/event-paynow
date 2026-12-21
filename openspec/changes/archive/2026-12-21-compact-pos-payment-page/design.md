# Design

## Context

`page()` in `apps/pos/src/view.ts` renders the header. When it receives a `checkoutNonce` it wraps the header in `<details id="checkout-header">`, adds the Hide and Show header toggle and a small script (CSP nonce) that applies the `pos_checkout_header` preference from `localStorage` and saves changes. Only the checkout route passes the nonce. Its styles (`.checkout-header`, `.checkout-main`, `.checkout`) give the compact header and the 1 rem spacing. The payment page (`paymentPage`, route `/payments/:reference`) uses the regular header, the standard `.card` padding (`clamp(1.25rem,4vw,2.5rem)`), `.payment{max-width:31rem;margin:clamp(.25rem,4vh,2rem) auto}`, and a Content-Security-Policy that adds `img-src data:` for the inline QR but allows no script.

## Goals / Non-Goals

**Goals:** Same toggle, same stored preference and same compact spacing on the payment page; QR higher on a phone.

**Non-Goals:** New copy, a second preference, restyling the payment card, or touching other pages.

## Decisions

### Reuse the checkout header mechanism

`paymentPage` passes a nonce to `page()` exactly as checkout does. The existing script and styles apply unchanged, and both pages read and write the same `pos_checkout_header` key, so the choice is shared. A separate key was considered and rejected: a shopkeeper who hid the header to see the QR would otherwise have to hide it again on the next page, which is the current annoyance.

The calculator script bundled with the checkout nonce must not load on the payment page. The nonce parameter becomes an options object `{ nonce, calculator }`, or the calculator script is emitted only when the page has a calculator. The header script alone is serialised on the payment page.

### Combine the CSP for the payment page

The payment route currently replaces the policy with `paymentImagePolicy` (images from `data:`). It will now build one policy that keeps that image rule and adds `script-src 'nonce-<nonce>'`. The nonce is a fresh random value per response, as for checkout. The payment page keeps its `form-action` and `frame-ancestors` rules. When QR rendering fails and no data image is needed, the page still carries the nonce and works.

### Tighten spacing with the same classes

`<main>` gets `checkout-main` (1 rem top padding) when the nonce is present, so the payment page picks that up by the same condition. The payment card gets block padding of 1 rem (inline padding unchanged), and `.payment` margin drops to `0 auto`. The existing 31 rem width and the 304 px QR stay.

### Keep the floating Show header control clear

The collapsed toggle sits at the page's top right. Checkout reserves room by adding inline-end margin to its store name and heading. The payment card centres its text, so the same room is reserved symmetrically on both sides of its store name and amount, which keeps them centred and clear of the icon at 320 px with Extra large text.

### Only the payment page, not the void confirmation

`voidPaymentPage` and every other page keep the regular header. A payment page can be pending, received, voided, cash or in an inactive shop; all use one template, so all get the toggle.

## Risks / Trade-offs

- A script nonce is now needed on a page with payment data. The nonce is per response and the script is the same short, static snippet as checkout, with no user data in it. The CSP otherwise stays as strict.
- Payment page screenshots shared by a shopkeeper will show less navigation when the header is collapsed. That is the intent.
- The shared preference means a shopkeeper who collapsed the header at checkout never sees the header on the payment page unless they restore it. The Show header control is always there.

## Migration Plan

Presentation only. Ship with a normal release; no data, configuration or database change. The stored preference key is unchanged, so existing choices carry over.
