import { formatCents } from '@event-paynow/paynow-qr';
import type { Payment, Store } from './repository';

const entities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => entities[character]!);
const statusLabels = { pending: 'Pending', received: 'Received', voided: 'Voided' };

export function page(title: string, content: string, signedIn = false) {
  return `<!doctype html>
<html lang="en-SG"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)} · PayNow POS</title><link rel="stylesheet" href="/style.css">
</head><body><header><div class="topbar">
<a class="brand" href="/"><span class="brand-mark" aria-hidden="true"></span>PayNow <strong>POS</strong></a>
${signedIn ? '<nav><a href="/store">Store settings</a><form method="post" action="/auth/sign-out"><button class="quiet">Sign out</button></form></nav>' : ''}
</div></header><main>${content}</main></body></html>`;
}

export function storePage(store?: Store, error?: string) {
  return page(
    'Store settings',
    `<section class="card single">
<h1>${store ? 'Store settings' : 'Set up your store'}</h1>
<p class="muted">Choose where customers will send their PayNow payments.</p>
${error ? `<p role="alert" class="error">${escapeHtml(error)}</p>` : ''}
<form method="post" action="/store">
<label for="store-name">Store name</label>
<input id="store-name" name="name" maxlength="80" required value="${escapeHtml(store?.display_name ?? '')}">
<label for="proxy">PayNow UEN or Singapore mobile number</label>
<input id="proxy" name="proxy" maxlength="40" required value="${escapeHtml(store?.proxy_value ?? '')}">
<label class="confirm"><input type="checkbox" name="registered" value="yes" required> I’ve checked that this destination is registered for PayNow.</label>
<button>Save store</button>
</form></section>`,
    true
  );
}

function recentPayments(payments: Payment[]) {
  const rows = payments.map(
    (payment) => `<li><a href="/payments/${escapeHtml(payment.reference)}">
<span><strong>SGD ${formatCents(payment.amount_cents)}</strong>${payment.description ? `<small class="description">${escapeHtml(payment.description)}</small>` : ''}<small>${escapeHtml(payment.reference)} · ${timestamp.format(payment.created_at)}</small></span>
<span class="badge ${payment.status}">${statusLabels[payment.status]}</span>
</a></li>`
  );
  return `<aside class="card recent"><h2>Recent payments</h2>
${rows.length ? `<ul>${rows.join('')}</ul>` : '<p class="muted">No payments yet.</p>'}</aside>`;
}

export function checkoutPage(
  store: Store,
  submission: string,
  payments: Payment[] | undefined,
  {
    amount = '',
    description = '',
    error,
  }: { amount?: string; description?: string; error?: string } = {}
) {
  return page(
    'Checkout',
    `<div class="workspace"><section class="card checkout">
<div class="store-name">${escapeHtml(store.display_name)}</div>
<h1>New sale</h1>
${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ''}
<form method="post" action="/payments">
<input type="hidden" name="submission" value="${escapeHtml(submission)}">
<label for="amount">Amount</label>
<div class="amount-field"><span>SGD</span><input id="amount" name="amount" inputmode="decimal" autocomplete="off" maxlength="12" placeholder="0.00" required value="${escapeHtml(amount)}"></div>
<label for="description">Description (optional)</label>
<input id="description" name="description" value="${escapeHtml(description)}" aria-describedby="description-limit">
<p id="description-limit" class="muted">Up to 120 characters. Visible in this POS.</p>
<button class="primary">Generate QR</button>
</form></section>${payments ? recentPayments(payments) : ''}</div>`,
    true
  );
}

const timestamp = new Intl.DateTimeFormat('en-SG', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Singapore',
});

export function paymentPage(
  payment: Payment,
  {
    error,
    editAmount,
    qrImage,
  }: { error?: string; editAmount?: string; qrImage?: string | undefined } = {}
) {
  const active = payment.status === 'pending';
  const reference = escapeHtml(payment.reference);
  const revision = `<input type="hidden" name="revision" value="${payment.revision}">`;
  const qrSource = qrImage ?? `/payments/${payment.reference}/qr.png?revision=${payment.revision}`;
  return page(
    'Payment',
    `<section class="card payment">
<div class="store-name">${escapeHtml(payment.merchant_name)}</div>
<p class="badge ${payment.status}">${statusLabels[payment.status]}</p>
<h1 class="total"><span>SGD</span> ${formatCents(payment.amount_cents)}</h1>
<p class="reference">Reference <strong>${reference}</strong></p>
${payment.description ? `<p class="description">${escapeHtml(payment.description)}</p>` : ''}
${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ''}
${
  active
    ? `<img class="payment-qr" src="${escapeHtml(qrSource)}" alt="Scan with a banking app to pay SGD ${formatCents(payment.amount_cents)}">
${payment.original_amount_cents === null ? '' : '<p class="muted">Amount updated. Use this QR in place of any earlier copy.</p>'}
<p class="muted">Check the credited amount in your banking app before confirming.</p>
<form method="post" action="/payments/${reference}/receive">${revision}<button class="primary">Mark as received</button></form>
<details class="payment-edit"${editAmount !== undefined ? ' open' : ''}>
<summary>Edit amount</summary>
<form method="post" action="/payments/${reference}/amount">${revision}
<label for="edit-amount">New amount (SGD)</label>
<input id="edit-amount" name="amount" inputmode="decimal" maxlength="12" required value="${escapeHtml(editAmount ?? formatCents(payment.amount_cents))}">
<button>Save amount</button></form></details>
<div class="payment-links"><a href="/">Back to checkout</a><a href="/payments/${reference}/void">Void payment</a></div>`
    : `<p class="muted">${payment.status === 'voided' ? `Voided on ${timestamp.format(payment.voided_at!)} SGT.` : `Recorded by you on ${timestamp.format(payment.received_at!)} SGT.`}</p>
<a class="button primary" href="/">New sale</a>`
}
</section>`,
    true
  );
}

export function voidPaymentPage(payment: Payment) {
  const reference = escapeHtml(payment.reference);
  return page(
    'Void payment',
    `<section class="card single">
<h1>Void payment?</h1>
<p>SGD ${formatCents(payment.amount_cents)} · ${reference}</p>
<p>This removes the payment from recent payments and retires its QR in the POS. Voiding cannot cancel a PayNow transfer.</p>
<form method="post" action="/payments/${reference}/void">
<input type="hidden" name="revision" value="${payment.revision}">
<button>Confirm void</button> <a href="/payments/${reference}">Keep payment</a>
</form></section>`,
    true
  );
}

export const stylesheet = `
:root{font-family:Geist,system-ui,sans-serif;color:#20172b;background:#f6f3f8;line-height:1.5;--accent:#652a88;--line:#e6deed}
*,*::before,*::after{box-sizing:border-box}
body{margin:0} header{background:#fff;border-bottom:1px solid var(--line)}
.topbar{max-width:72rem;margin:auto;display:flex;justify-content:space-between;align-items:center;gap:1rem;padding:1rem clamp(1rem,5vw,3rem)}
.brand{display:flex;align-items:center;gap:.4rem;font-size:1.05rem;white-space:nowrap;text-decoration:none;color:#20172b}
.brand-mark{width:1.2rem;height:1.2rem;border:4px solid var(--accent);border-radius:.35rem;margin-right:.35rem}
nav{display:flex;align-items:center;gap:clamp(.65rem,3vw,1.5rem);font-size:.9rem}
main{max-width:72rem;margin:auto;padding:clamp(1rem,5vw,3rem)}
h1,h2,p{margin:0 0 1rem}h1{font-size:clamp(1.7rem,4vw,2.7rem);line-height:1.12;letter-spacing:-.04em}h2{font-size:1.1rem;letter-spacing:-.015em}
a{color:var(--accent)}a:focus-visible,button:focus-visible,input:focus-visible{outline:3px solid #9f6bbe;outline-offset:3px}
.card{background:#fff;border:1px solid var(--line);border-radius:1.4rem;padding:clamp(1.25rem,4vw,2.5rem);min-width:0}
.single{max-width:34rem;margin:3vh auto} .muted{color:#645a70}.error{color:#962139;font-weight:600}
label{display:block;font-weight:600;margin-bottom:.5rem}input:not([type=checkbox]){width:100%;padding:.8rem 1rem;border:1px solid #a69ab2;border-radius:.65rem;font:inherit;color:inherit;margin-bottom:1rem}
button,.button{display:inline-flex;align-items:center;justify-content:center;min-height:2.85rem;border:0;border-radius:.65rem;padding:.65rem 1rem;background:var(--accent);color:white;font:inherit;font-weight:650;text-decoration:none;cursor:pointer}
.confirm{display:flex;align-items:baseline;gap:.55rem;margin-bottom:1.1rem;font-weight:400}
.workspace{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:start;gap:clamp(1rem,4vw,2rem);max-width:58rem;margin:clamp(.25rem,4vh,2rem) auto}
.payment{max-width:31rem;margin:clamp(.25rem,4vh,2rem) auto}.recent{padding:clamp(1.2rem,3vw,1.75rem)}.recent ul{list-style:none;margin:0;padding:0}
.recent li+li{border-top:1px solid var(--line)}.recent a{display:flex;align-items:center;justify-content:space-between;gap:.55rem;padding:.65rem .25rem;text-decoration:none;color:inherit}
.recent a:hover strong{text-decoration:underline}.recent small{display:block;color:#645a70}.recent .badge{margin:0}
@media(max-width:660px){.workspace{grid-template-columns:1fr}.topbar{flex-wrap:wrap}}
.store-name{font-size:.88rem;letter-spacing:.04em;font-weight:600;color:#645a70;margin-bottom:.7rem;overflow-wrap:anywhere}
.amount-field{display:flex;align-items:center;border:1px solid #a69ab2;border-radius:.8rem;padding:0 1rem;margin-bottom:1.15rem;gap:.6rem}
.amount-field:focus-within{outline:3px solid #9f6bbe;outline-offset:2px}
.amount-field span{font-size:.9rem;font-weight:650;color:#645a70}.amount-field input:not([type=checkbox]){border:0;margin:0;outline:0;font-size:clamp(2rem,8vw,3.35rem);font-weight:625;letter-spacing:-.05em;padding:.45rem 0;min-width:0}
.primary{width:100%}.payment{text-align:center}.payment-qr{display:block;margin:1rem auto;width:min(100%,19rem);height:auto;padding:.55rem;border:1px solid var(--line);border-radius:1rem;background:white}
.badge{display:inline-block;border-radius:2rem;padding:.3rem .75rem;font-size:.78rem;font-weight:700;margin:0 0 .7rem}
.pending{background:#fff0ce;color:#735300}.received{background:#def3e6;color:#23563a}.total{font-size:clamp(2.1rem,9vw,3.5rem);margin:0 0 .45rem;font-variant-numeric:tabular-nums}
.total span{font-size:.45em;letter-spacing:0}.reference{color:#645a70;font-size:.85rem;margin-bottom:.55rem}.reference strong{letter-spacing:.07em;color:#20172b}
.description{overflow-wrap:anywhere}
.payment-edit{margin-top:1rem;text-align:left}.payment-edit summary{cursor:pointer;color:var(--accent)}.payment-edit form{margin-top:.75rem}
.payment-links{display:flex;justify-content:space-between;gap:1rem;margin-top:1rem}.voided{background:#eee7f1;color:#55475c}
button:hover,.button:hover{background:#4d2068}.quiet{background:transparent;color:var(--accent);padding:.15rem}.quiet:hover{background:#f3edf7}
`;
