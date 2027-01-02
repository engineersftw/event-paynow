import { createHash } from 'node:crypto';
import { formatCents, MAX_CENTS, renderQrSvg } from '@engineersftw/sg-payment-qr';
import { posFont, posIcon, posLogo, posPreview } from './brand';
import { initializeCounterNavigation } from './counter-navigation';
import { type CounterReply, counterViewHeader, counterViewVersion } from './counter-view';
import { type Locale, languageNames, languageShort, messages } from './locale';
import { normalizeTagKey, type PaymentDetailsDraft } from './payment-tags';
import {
  type ReportQuery,
  reportAmount,
  reportPageSizes,
  reportPath,
  reportPerson,
  reportSorts,
  reportStatuses,
  type ShopReport,
} from './report';
import type { Member, Payment, Person, Shop, Store } from './repository';
import { createSaleCalculator } from './sale-calculator';
import { initializeSaleCalculator } from './sale-calculator-dialog';
import type { PaymentMethod } from './schema';
import { mountTagPickers } from './tag-picker';
import { textSizes } from './text-size';
import { currentViewContext } from './view-context';

const entities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const globeIcon =
  '<svg class="icon" viewBox="0 0 24 24"  fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>';
const swapIcon =
  '<svg class="icon" viewBox="0 0 24 24"  fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg>';
const profileIcon =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/></svg>';

const calculatorIcon =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M8 7h8M8 12h1m6 0h1m-8 5h1m6 0h1"/></svg>';

const checkoutHeaderScript = `
(() => {
  const header = document.getElementById('checkout-header');
  const preference = 'pos_checkout_header';
  try {
    header.open = localStorage.getItem(preference) !== 'collapsed';
  } catch {
    // A storage restriction still allows the native disclosure to work.
  }
  let wasOpen = header.open;
  header.addEventListener('toggle', () => {
    if (header.open === wasOpen) return;
    wasOpen = header.open;
    try {
      localStorage.setItem(preference, wasOpen ? 'expanded' : 'collapsed');
    } catch {
      // Keep the selection for the current page.
    }
  });
})();
`;

// Serving the nonce-authorized client as a versioned asset keeps it out of each view response.
export const counterScript = `${checkoutHeaderScript}
(() => {
  const mountControls = () => {
    (${initializeSaleCalculator.toString()})(${createSaleCalculator.toString()}, ${MAX_CENTS});
    (${mountTagPickers.toString()})(${normalizeTagKey.toString()});
  };
  mountControls();
  (${initializeCounterNavigation.toString()})(mountControls, ${JSON.stringify(counterViewHeader)}, ${JSON.stringify(counterViewVersion)});
})();
`;
export const counterScriptPath = `/counter.${createHash('sha256').update(counterScript).digest('hex').slice(0, 16)}.js`;

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => entities[character]!);

function landingMetadata(
  locale: Locale,
  title: string,
  origin: string,
  override: { description?: string | undefined; path?: string | undefined } = {}
) {
  const { description: landingDescription, previewAlt } = messages[locale].landing;
  const description = override.description ?? landingDescription;
  const canonical = new URL(override.path ?? '/', origin).href;
  const image = new URL(posPreview.path, origin).href;
  const openGraph = {
    'og:title': title,
    'og:description': description,
    'og:type': 'website',
    'og:site_name': 'PayNow POS',
    'og:locale': openGraphLocales[locale],
    'og:url': canonical,
    'og:image': image,
    'og:image:type': posPreview.type,
    'og:image:width': String(posPreview.width),
    'og:image:height': String(posPreview.height),
    'og:image:alt': previewAlt,
  };
  const named = {
    description,
    'twitter:card': 'summary_large_image',
    'twitter:title': title,
    'twitter:description': description,
    'twitter:image': image,
    'twitter:image:alt': previewAlt,
  };
  return [
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    ...Object.entries(openGraph).map(
      ([property, value]) => `<meta property="${property}" content="${escapeHtml(value)}">`
    ),
    ...Object.entries(named).map(
      ([name, value]) => `<meta name="${name}" content="${escapeHtml(value)}">`
    ),
  ].join('\n');
}

const linkedinUrl = 'https://linkedin.com/in/miccheng';
const repositoryUrl = 'https://github.com/engineersftw/event-paynow';
const external = (url: string, label: string) =>
  `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;

function footer(copy: (typeof messages)[Locale]) {
  return `<footer class="site-footer"><span>${copy.footerBuilt(external(linkedinUrl, 'Michael Cheng'))}</span> <span>${copy.footerOpen(external(repositoryUrl, copy.footerOpenSource))}</span> <span class="site-disclaimer">${copy.footerTrademark}</span></footer>`;
}

export function page(
  locale: Locale,
  heading:
    | string
    | {
        text: string;
        publicOrigin: string;
        description?: string;
        path?: string;
      },
  content: string,
  signedIn = false,
  returnTo = '/',
  shop?: Shop,
  checkoutNonce?: string
) {
  const copy = messages[locale];
  const title = `${typeof heading === 'string' ? heading : heading.text} · PayNow POS`;
  const metadata =
    typeof heading === 'string'
      ? ''
      : landingMetadata(locale, title, heading.publicOrigin, heading);
  const { textSize, shops, activeShopId } = currentViewContext();
  const sizeLabels = {
    standard: copy.textStandard,
    large: copy.textLarge,
    larger: copy.textLarger,
  };
  const sizeButtons = textSizes
    .map(
      (value) =>
        `<button class="quiet" name="size" value="${value}" aria-pressed="${value === textSize}">${sizeLabels[value]}</button>`
    )
    .join('');
  const languageButtons = Object.entries(languageNames)
    .map(
      ([value, label]) =>
        `<button class="quiet" name="locale" value="${value}" lang="${value}" aria-pressed="${value === locale}">${label}</button>`
    )
    .join('');
  return `<!doctype html>
<html lang="${locale}"${textSize === 'standard' ? '' : ` data-text="${textSize}"`}><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title><link rel="stylesheet" href="${stylesheetPath}">
<link rel="icon" type="${posIcon.type}" sizes="${posIcon.width}x${posIcon.height}" href="${posIcon.path}">
${metadata}
</head><body><header>${
    checkoutNonce
      ? `<details id="checkout-header" class="checkout-header" open><summary class="checkout-header-toggle">
<span class="checkout-header-chevron" aria-hidden="true"></span><span class="checkout-header-hide">${copy.hideHeader}</span><span class="checkout-header-show">${copy.showHeader}</span>
</summary>`
      : ''
  }<div class="topbar"><div class="header-row">
<a class="brand" href="/"><img src="${posLogo.path}" width="${posLogo.width}" height="${posLogo.height}" alt="PayNow POS"></a>
${
  signedIn
    ? `<nav class="account-nav">${shop ? `<a href="/" class="active-shop"${returnTo === '/' ? ' aria-current="page"' : ''}>${escapeHtml(shop.display_name)}</a><a href="/reports?shop=${escapeHtml(shop.id)}"${returnTo.startsWith('/reports?') ? ' aria-current="page"' : ''}>${copy.reports}</a>` : ''}<a href="/store">${copy.storeSettings}</a></nav>`
    : ''
}
</div>
<div class="header-menus">${
    signedIn && shops
      ? `<details class="shop-menu" name="header-options"><summary aria-label="${copy.switchShop}">${swapIcon}<span class="shop-tooltip" aria-hidden="true">${copy.switchShop}</span></summary>
<div class="shop-options">${shopChoices(
          shops.filter((choice) => choice.is_active !== false),
          shop?.id ?? activeShopId,
          copy.inactiveBadge
        )}<a class="all-shops" href="/shops">${copy.allShops}</a></div></details>`
      : ''
  }
<details class="text-size-menu" name="header-options"><summary aria-label="${copy.textSize}: ${sizeLabels[textSize]}"><span class="text-size-icon" aria-hidden="true">A<small>A</small></span></summary>
<form class="language-switch" method="post" action="/text-size" aria-label="${copy.textSize}">
<input type="hidden" name="returnTo" value="${escapeHtml(returnTo)}">${sizeButtons}
</form></details><details class="language-menu" name="header-options"><summary aria-label="${copy.language}">${globeIcon}<span>${languageShort[locale]}</span></summary>
<form class="language-switch" method="post" action="/language" aria-label="${copy.language}">
<input type="hidden" name="returnTo" value="${escapeHtml(returnTo)}">${languageButtons}
</form></details>${signedIn ? `<a href="/profile" class="profile-link" aria-label="${copy.profile}"${returnTo === '/profile' ? ' aria-current="page"' : ''}>${profileIcon}</a>` : ''}</div></div>
${checkoutNonce ? '</details>' : ''}</header>${
    checkoutNonce
      ? `<main class="checkout-main">
<div id="counter-status" hidden data-loading="${escapeHtml(copy.counterLoading)}" data-saving="${escapeHtml(copy.counterSaving)}" data-uncertain="${escapeHtml(copy.counterUncertain)}" data-receipt-uncertain="${escapeHtml(copy.updateUnconfirmed)}" data-checkout="${escapeHtml(copy.returnToCheckout)}" data-reopen="${escapeHtml(copy.reopenPayment)}">
<p role="status"></p><button type="button" hidden>${copy.counterRetry}</button><a href="/" hidden></a>
</div>
<div id="counter-content" data-scope="${escapeHtml(counterScope(locale, shop))}">${content}</div></main>
<script defer nonce="${escapeHtml(checkoutNonce)}" src="${counterScriptPath}"></script>`
      : `<main>${content}</main>`
  }${footer(copy)}</body></html>`;
}

export function profilePage(locale: Locale, shop?: Shop) {
  const copy = messages[locale];
  const { account } = currentViewContext();
  const name = account?.name?.trim() || account?.email?.trim() || copy.unnamedShopkeeper;
  return page(
    locale,
    copy.profile,
    `<section class="card single"><h1>${copy.profile}</h1><p class="profile-name">${escapeHtml(name)}</p>
<form method="post" action="/auth/sign-out"><button class="quiet profile-sign-out">${copy.signOut}</button></form></section>`,
    true,
    '/profile',
    shop
  );
}

const openGraphLocales: Record<Locale, string> = {
  'en-SG': 'en_SG',
  'zh-Hans-SG': 'zh_SG',
  'ms-SG': 'ms_SG',
  'ta-SG': 'ta_SG',
};

// A real QR that encodes plain text, not a payment: scanning it pays nobody.
const sampleQr = renderQrSvg('PayNow POS sample. This QR does not start a payment.');

export function landingPage(locale: Locale, origin: string, sharedShops: boolean) {
  const copy = messages[locale];
  const landing = copy.landing;
  const steps = landing.steps
    .map(({ title, body }) => `<li><h3>${escapeHtml(title)}</h3><p>${escapeHtml(body)}</p></li>`)
    .join('');
  return page(
    locale,
    { text: landing.title, publicOrigin: origin },
    `<div class="landing">
<section class="landing-intro" aria-labelledby="landing-title">
<h1 id="landing-title">${escapeHtml(landing.title)}</h1>
<p>${escapeHtml(landing.description)}</p>
<a class="button landing-sign-in" href="/auth/google">${escapeHtml(copy.googleSignIn)}</a>
<div class="landing-sample" role="img" aria-label="${escapeHtml(copy.sampleCard)}">${sampleQr}<strong class="sample-amount">SGD 12.50</strong><span class="sample-label" aria-hidden="true">${escapeHtml(copy.sampleCard)}</span></div>
</section>
<section class="landing-steps" aria-labelledby="landing-steps-title">
<h2 id="landing-steps-title">${escapeHtml(landing.howItWorks)}</h2>
<ol>${steps}</ol>
${sharedShops ? `<p class="landing-reports">${escapeHtml(landing.reporting)}</p>` : ''}
</section>
</div>`
  );
}

function shopField(shop?: Shop) {
  return shop ? `<input type="hidden" name="shop" value="${escapeHtml(shop.id)}">` : '';
}

type ShopChoice = Pick<Shop, 'id' | 'display_name'> & { is_active?: boolean };

function shopChoices(
  shops: ShopChoice[],
  activeShopId: string | undefined,
  inactiveLabel: string,
  returnTo?: string
) {
  return shops
    .map(
      (shop) => `<form method="post" action="/shops/select">
${returnTo ? `<input type="hidden" name="returnTo" value="${escapeHtml(returnTo)}">` : ''}
<button class="shop-choice" name="shop" value="${escapeHtml(shop.id)}"${shop.id === activeShopId ? ' aria-current="true"' : ''}>${escapeHtml(shop.display_name)}${shop.is_active === false ? ` <span class="badge inactive">${inactiveLabel}</span>` : ''}</button>
</form>`
    )
    .join('');
}

export function shopsPage(locale: Locale, shops: ShopChoice[], returnTo = '/', activeShop?: Shop) {
  const copy = messages[locale];
  const paymentLink = returnTo !== '/';
  const heading = paymentLink ? copy.switchShop : copy.chooseShop;
  return page(
    locale,
    heading,
    `<section class="card single"><h1>${heading}</h1>
<div class="shop-list">${shopChoices(shops, activeShop?.id, copy.inactiveBadge, returnTo)}</div><a class="button" href="/shops/new">${copy.createShop}</a></section>`,
    true,
    returnTo === '/' ? '/shops' : returnTo,
    activeShop
  );
}

function inviteSection(locale: Locale, shop: Shop) {
  const copy = messages[locale];
  return `<h2>${copy.inviteMember}</h2><p class="muted">${copy.inviteHelp}</p><form method="post" action="/shop/invite">${shopField(shop)}<button>${copy.createInvite}</button></form>`;
}

function teamSection(
  locale: Locale,
  shop: Shop,
  team: {
    members: Member[];
    you: string;
    reset?: ResetTrail | undefined;
  }
) {
  const copy = messages[locale];
  const rows = team.members
    .map((member) => {
      const me = member.id === team.you;
      const name = member.name ?? copy.unnamedShopkeeper;
      const action =
        team.members.length > 1
          ? `<a class="button quiet-button" href="/store/members/${escapeHtml(member.id)}/remove">${me ? copy.leaveShop : copy.removeShopkeeper}</a>`
          : '';
      return `<li><span><strong>${escapeHtml(name)}</strong>${me ? ` <span class="badge you">${copy.you}</span>` : ''}${member.email ? `<small>${escapeHtml(member.email)}</small>` : ''}${member.joined_at ? `<small>${copy.joinedOn(timestamp[locale].format(member.joined_at))}</small>` : ''}</span>${action}</li>`;
    })
    .join('');
  return `<section class="card single team"><h2>${copy.shopkeepers}</h2>
<ul class="members">${rows}</ul>${team.members.length < 2 ? `<p class="muted">${copy.lastShopkeeper}</p>` : ''}
${inviteSection(locale, shop)}</section>${manageSection(locale, shop, team.reset)}`;
}

type ResetTrail = Person & { at: Date };

function manageSection(locale: Locale, shop: Shop, reset?: ResetTrail) {
  const copy = messages[locale];
  const toggle = shop.is_active
    ? `<p class="muted">${copy.deactivateHelp}</p><form method="post" action="/store/status">${shopField(shop)}<input type="hidden" name="active" value="no"><button class="quiet-button">${copy.deactivateShop}</button></form>`
    : `<p class="muted">${copy.reactivateHelp}</p><form method="post" action="/store/status">${shopField(shop)}<input type="hidden" name="active" value="yes"><button>${copy.reactivateShop}</button></form>`;
  return `<section class="card single manage"><h2>${copy.manageShop}</h2>${toggle}
<h2>${copy.resetSales}</h2><p class="muted">${copy.resetHelp}</p>${reset ? `<p class="muted">${escapeHtml(copy.lastReset(timestamp[locale].format(reset.at), reset.name ?? reset.email ?? copy.unnamedShopkeeper))}</p>` : ''}<a class="button danger" href="/store/reset">${copy.resetSales}</a></section>`;
}

export function resetSalesPage(locale: Locale, shop: Shop, error?: string) {
  const copy = messages[locale];
  return page(
    locale,
    copy.resetSales,
    `<section class="card single"><h1>${copy.resetSales}</h1>
<p>${escapeHtml(copy.resetWarning(shop.display_name))}</p>
${error ? `<p role="alert" class="error">${escapeHtml(error)}</p>` : ''}
<form method="post" action="/store/reset">${shopField(shop)}
<label for="confirm-name">${escapeHtml(copy.resetConfirmLabel(shop.display_name))}</label>
<input id="confirm-name" name="confirm" autocomplete="off" required>
<button class="danger">${copy.resetButton}</button></form>
<p><a href="/store">${copy.cancel}</a></p></section>`,
    true,
    '/store',
    shop
  );
}

export function removeMemberPage(locale: Locale, shop: Shop, member: Member, you: boolean) {
  const copy = messages[locale];
  const question = you
    ? copy.leaveConfirm(shop.display_name)
    : copy.removeConfirm(member.name ?? member.email ?? copy.unnamedShopkeeper, shop.display_name);
  return page(
    locale,
    you ? copy.leaveShop : copy.removeShopkeeper,
    `<section class="card single"><h1>${you ? copy.leaveShop : copy.removeShopkeeper}</h1><p>${escapeHtml(question)}</p>
<form method="post" action="/store/members/${escapeHtml(member.id)}/remove">${shopField(shop)}<button>${you ? copy.leaveShop : copy.removeShopkeeper}</button></form>
<p><a href="/store">${copy.cancel}</a></p></section>`,
    true,
    '/store',
    shop
  );
}

export function inviteCreatedPage(locale: Locale, shop: Shop, link: string, nonce: string) {
  const copy = messages[locale];
  return page(
    locale,
    copy.inviteLink,
    `<section class="card single"><h1>${copy.inviteLink}</h1><p class="muted">${copy.inviteHelp}</p>
<label for="invite-link">${copy.inviteLink}</label>
<div id="invite-copy" data-copy="${escapeHtml(copy.copyLink)}" data-done="${escapeHtml(copy.linkCopied)}" data-manual="${escapeHtml(copy.copyLinkManually)}"><input id="invite-link" value="${escapeHtml(link)}" readonly autocomplete="off"></div>
<script nonce="${escapeHtml(nonce)}">
const box = document.getElementById('invite-copy');
const input = document.getElementById('invite-link');
const button = document.createElement('button');
const status = document.createElement('p');
button.type = 'button';
button.textContent = box.dataset.copy;
status.setAttribute('role', 'status');
status.className = 'muted';
button.onclick = () => {
  const done = (text) => { status.textContent = text; };
  input.select();
  (navigator.clipboard ? navigator.clipboard.writeText(input.value) : Promise.reject()).then(
    () => done(box.dataset.done),
    () => done(box.dataset.manual)
  );
};
box.append(button);
box.after(status);
</script>
<p class="muted">${copy.inviteShownOnce}</p>
<a href="/store">${copy.backToStore}</a></section>`,
    true,
    '/store',
    shop
  );
}

export function inviteOpenPage(locale: Locale, origin: string, nonce: string) {
  const copy = messages[locale];
  return page(
    locale,
    {
      text: copy.invitePreviewTitle,
      publicOrigin: origin,
      description: copy.invitePreviewDescription,
      path: '/invite/open',
    },
    `<section class="card single"><h1>${copy.invitePreviewTitle}</h1><p class="muted">${copy.invitePreviewDescription}</p>
<a class="button" href="/invite">${copy.inviteContinue}</a>
<script nonce="${escapeHtml(nonce)}">location.replace('/invite');</script></section>`
  );
}

export function invitePage(
  locale: Locale,
  options: {
    signedIn: boolean;
    signedOutLink?: boolean;
    shop?: (Pick<Shop, 'display_name'> & { member: boolean }) | undefined;
  }
) {
  const copy = messages[locale];
  let content: string;
  if (options.shop) {
    const label = options.shop.member ? copy.openShop : copy.acceptInvite;
    content = `<h1>${escapeHtml(options.shop.display_name)}</h1>
<form method="post" action="/invite/accept"><button>${label}</button></form>`;
  } else if (options.signedOutLink) {
    content = `<h1>${copy.inviteSignIn}</h1><a class="button" href="/auth/google">${copy.googleSignIn}</a>`;
  } else {
    content = `<h1>${copy.inviteUnavailable}</h1><a href="/">${copy.returnToCheckout}</a>`;
  }
  return page(
    locale,
    copy.inviteLink,
    `<section class="card single">${content}</section>`,
    options.signedIn,
    '/invite'
  );
}

export function inviteLandingPage(locale: Locale, origin: string, nonce: string, pending = false) {
  const copy = messages[locale];
  // og:url and canonical of the open page point here, so this address needs the same tags.
  return page(
    locale,
    {
      text: copy.invitePreviewTitle,
      publicOrigin: origin,
      description: copy.invitePreviewDescription,
      path: '/invite/open',
    },
    `<section class="card single">
<p id="invite-invalid" hidden>${copy.inviteUnavailable}</p>
<noscript><p>${copy.inviteNeedsBrowser}</p></noscript>
<script nonce="${escapeHtml(nonce)}">
const token = location.hash.slice(1);
const pending = ${pending};
const showError = () => { document.getElementById('invite-invalid').hidden = false; };
if (/^[A-Za-z0-9_-]{43}$/.test(token)) {
  // Suppress the Referer while retaining the Origin required for the same-origin POST.
  fetch('/invite/open', {
    method: 'POST',
    mode: 'same-origin',
    redirect: 'manual',
    referrer: '',
    referrerPolicy: 'origin',
    body: new URLSearchParams({ token }),
  }).then(response => {
    if (response.type === 'opaqueredirect') location.replace('/invite');
    else showError();
  }, showError);
} else if (pending && !token) {
  // The link was already opened here (reload or back): the invitation cookie is set.
  location.replace('/invite');
} else {
  showError();
}
</script></section>`
  );
}

export type TagManagement = {
  tags: { id: string; label: string; sales: number }[];
  editable: boolean;
  error?: string;
  // The text typed in a form that was refused: a tag id, or '' for the new-tag form.
  draft?: { id: string; value: string };
};

function tagSection(
  locale: Locale,
  shop: Shop | undefined,
  { tags, editable, error, draft }: TagManagement
) {
  const copy = messages[locale];
  const rows = tags
    .map((tag) => {
      const value = draft?.id === tag.id ? draft.value : tag.label;
      const name = escapeHtml(tag.label);
      return editable
        ? `<li><form method="post" action="/store/tags/${tag.id}">${shopField(shop)}<label class="visually-hidden" for="tag-${tag.id}">${escapeHtml(copy.renameTagLabel.replace('{tag}', tag.label))}</label><input id="tag-${tag.id}" name="name" maxlength="40" required value="${escapeHtml(value)}"><button>${copy.renameTag}</button> <a class="button danger" href="/store/tags/${tag.id}/delete">${copy.deleteTag}</a></form><small class="muted">${copy.tagSales(tag.sales)}</small></li>`
        : `<li><span>${name}</span> <small class="muted">${copy.tagSales(tag.sales)}</small></li>`;
    })
    .join('');
  return `<section class="card single tag-manager"><h2>${copy.manageTags}</h2><p class="muted">${copy.manageTagsHelp}</p>
${error ? `<p role="alert" class="error">${escapeHtml(error)}</p>` : ''}
${editable ? '' : `<p class="muted">${copy.tagsInactive}</p>`}
${tags.length ? `<ul class="tag-list">${rows}</ul>` : `<p class="muted">${copy.noShopTags}</p>`}
${editable ? `<form method="post" action="/store/tags">${shopField(shop)}<label for="new-tag">${copy.newTag}</label><input id="new-tag" name="name" maxlength="40" required value="${escapeHtml(draft?.id === '' ? draft.value : '')}"><button>${copy.addTag}</button></form>` : ''}</section>`;
}

export function deleteTagPage(
  locale: Locale,
  shop: Shop | undefined,
  tag: { id: string; label: string; sales: number }
) {
  const copy = messages[locale];
  return page(
    locale,
    copy.deleteTagTitle,
    `<section class="card single"><h1>${copy.deleteTagTitle}</h1>
<p>${escapeHtml(copy.deleteTagWarning(tag.label, tag.sales))}</p>
<form method="post" action="/store/tags/${tag.id}/delete">${shopField(shop)}<button class="danger">${copy.deleteTagButton}</button></form>
<p><a href="/store">${copy.cancel}</a></p></section>`,
    true,
    '/store'
  );
}

export function storePage(
  locale: Locale,
  store?: Store,
  error?: string,
  shop?: Shop,
  create = false,
  team?: {
    members: Member[];
    you: string;
    reset?: ResetTrail | undefined;
  },
  tags?: TagManagement
) {
  const copy = messages[locale];
  return page(
    locale,
    create ? copy.createShop : copy.storeSettings,
    `<section class="card single">
<h1>${create ? copy.createShop : store ? copy.storeSettings : copy.setUpStore}</h1>
<p class="muted">${copy.storeDestination}</p>
${error ? `<p role="alert" class="error">${escapeHtml(error)}</p>` : ''}
<form method="post" action="${create ? '/shops/new' : '/store'}">
${shopField(shop)}
<label for="store-name">${copy.storeName}</label>
<input id="store-name" name="name" maxlength="80" required value="${escapeHtml(store?.display_name ?? '')}">
<label for="recipient">${copy.recipientName}</label>
<input id="recipient" name="recipient" maxlength="80" required value="${escapeHtml(store?.recipient_name ?? '')}" aria-describedby="recipient-help">
<p id="recipient-help" class="muted">${copy.recipientHelp}</p>
<label for="proxy">${copy.payeeProxy}</label>
<input id="proxy" name="proxy" maxlength="40" required value="${escapeHtml(store?.proxy_value ?? '')}">
<label class="confirm"><input type="checkbox" name="registered" value="yes" required> ${copy.confirmProxy}</label>
<button>${copy.saveStore}</button>
</form></section>${tags ? tagSection(locale, shop, tags) : ''}${shop && team ? teamSection(locale, shop, team) : ''}`,
    true,
    create ? '/shops/new' : '/store',
    shop
  );
}

function tagBadges(tags?: string[]) {
  return tags?.length
    ? `<span class="payment-tags">${tags.map((tag) => `<span class="payment-tag">${escapeHtml(tag)}</span>`).join('')}</span>`
    : '';
}

function tagPicker(copy: (typeof messages)[Locale], value: string, shop?: Shop) {
  return `<details class="tag-picker"${value ? ' open' : ''}><summary>${copy.tags}</summary>
<div data-tag-picker data-shop="${escapeHtml(shop?.id ?? '')}" data-create="${escapeHtml(copy.tagCreate)}" data-remove="${escapeHtml(copy.tagRemove)}" data-invalid="${escapeHtml(copy.invalidTags)}">
<div data-tag-fallback><label for="payment-tags">${copy.tags}</label>
<textarea id="payment-tags" name="tags" rows="2" aria-describedby="payment-tags-help">${escapeHtml(value)}</textarea>
<p id="payment-tags-help" class="muted">${copy.tagsHelp}</p></div>
<div data-tag-enhanced hidden>
<div class="tag-options" data-tag-chips></div>
<label for="tag-search">${copy.tagSearch}</label>
<input id="tag-search" type="text" autocomplete="off" aria-controls="tag-choices">
<div class="tag-options" id="tag-choices" data-tag-choices aria-label="${copy.tags}"></div>
<p role="status" data-tag-message></p>
</div></div></details>`;
}

function recentPayments(locale: Locale, payments: Payment[]) {
  const copy = messages[locale];
  const rows = payments.map(
    (payment) => `<li><a href="/payments/${escapeHtml(payment.reference)}">
<span><strong>SGD ${formatCents(payment.amount_cents)}</strong>${payment.description ? `<small class="description">${escapeHtml(payment.description)}</small>` : ''}<small>${copy.paymentMethods[payment.payment_method]} · ${escapeHtml(payment.reference)} · ${timestamp[locale].format(payment.created_at)}</small>${tagBadges(payment.tags)}</span>
<span class="badge ${payment.status}">${copy[payment.status]}</span>
</a></li>`
  );
  return `<aside class="card recent"><h2>${copy.recentPayments}</h2>
${rows.length ? `<ul>${rows.join('')}</ul>` : `<p class="muted">${copy.noPayments}</p>`}</aside>`;
}

function saleCalculatorDialog(copy: (typeof messages)[Locale]) {
  const labels = copy.calculator;
  const keys = [
    ['7', '7', '7'],
    ['8', '8', '8'],
    ['9', '9', '9'],
    ['/', '÷', labels.divide],
    ['4', '4', '4'],
    ['5', '5', '5'],
    ['6', '6', '6'],
    ['*', '×', labels.multiply],
    ['1', '1', '1'],
    ['2', '2', '2'],
    ['3', '3', '3'],
    ['-', '−', labels.subtract],
    ['0', '0', '0'],
    ['.', '.', labels.decimal],
    ['=', '=', labels.equals],
    ['+', '+', labels.add],
  ];
  return `<dialog id="sale-calculator" class="sale-calculator" aria-labelledby="sale-calculator-title">
<h2 id="sale-calculator-title" tabindex="-1" autofocus>${labels.title}</h2>
<div class="calculator-display">
<span data-entry aria-hidden="true"></span>
<div class="calculator-result">
<output data-preview aria-label="${labels.payable}">—</output>
<p class="calculator-status" role="status" data-status data-range="${escapeHtml(copy.invalidAmount)}" data-divide-by-zero="${escapeHtml(labels.divideByZero)}" data-too-large="${escapeHtml(labels.tooLarge)}"></p>
<div class="calculator-status calculator-status-sizer" aria-hidden="true"><span>${escapeHtml(copy.invalidAmount)}</span><span>${escapeHtml(labels.divideByZero)}</span><span>${escapeHtml(labels.tooLarge)}</span></div>
</div>
</div>
<div class="calculator-keys" role="group" aria-label="${labels.keypad}">
${keys.map(([key, symbol, name]) => `<button type="button" data-key="${key}" aria-label="${name}">${symbol}</button>`).join('')}
</div>
<div class="calculator-edits">
<button type="button" data-key="clear">${labels.clear}</button>
<button type="button" data-key="backspace" aria-label="${labels.backspace}">⌫</button>
</div>
<div class="calculator-actions">
<button type="button" data-cancel>${copy.cancel}</button>
<button type="button" data-apply disabled>${labels.apply}</button>
</div>
</dialog>`;
}

function counterScope(locale: Locale, shop?: Shop) {
  return JSON.stringify([
    locale,
    currentViewContext().textSize,
    shop?.id,
    shop?.display_name,
    shop?.is_active,
    stylesheetPath,
    counterScriptPath,
  ]);
}

function counterView(
  locale: Locale,
  heading: string,
  html: string,
  path: string,
  shop: Shop | undefined,
  nonce: string | undefined,
  fragment: boolean
): string | CounterReply {
  if (fragment) {
    return {
      kind: 'view',
      path,
      title: `${heading} · PayNow POS`,
      html,
      scope: counterScope(locale, shop),
    };
  }
  return page(locale, heading, html, true, path, shop, nonce);
}

export function checkoutPage(
  locale: Locale,
  store: Store,
  submission: string,
  payments: Payment[] | undefined,
  nonce: string,
  {
    amount = '',
    description = '',
    tags = '',
    error,
    paymentMethod = 'paynow',
    shop,
    fragment = false,
  }: {
    shop?: Shop | undefined;
    amount?: string;
    description?: string;
    tags?: string;
    error?: string;
    paymentMethod?: PaymentMethod;
    fragment?: boolean;
  } = {}
) {
  const copy = messages[locale];
  return counterView(
    locale,
    copy.checkout,
    `<div class="workspace"><section class="card checkout">
<div class="store-name">${escapeHtml(store.display_name)}</div>
<h1>${copy.newSale}</h1>
${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ''}
${store.recipient_name ? '' : `<p class="muted" role="status">${copy.recipientMissing} <a href="/store">${copy.recipientMissingLink}</a></p>`}
${
  shop?.is_active === false
    ? `<p class="muted" role="status">${copy.inactiveNotice}</p><p><a class="button" href="/store">${copy.storeSettings}</a></p></section>${payments ? recentPayments(locale, payments) : ''}</div>`
    : `<form class="checkout-form" method="post" action="/payments/checkout">
${shopField(shop)}
<input type="hidden" name="submission" value="${escapeHtml(submission)}">
<div class="checkout-fields">
<label for="amount">${copy.amount}</label>
<div class="checkout-amount"><div class="amount-field"><span>SGD</span><input id="amount" name="amount" inputmode="decimal" autocomplete="off" maxlength="12" placeholder="0.00" required value="${escapeHtml(amount)}"></div>
<button type="button" id="open-sale-calculator" aria-label="${copy.calculator.title}" title="${copy.calculator.title}" aria-haspopup="dialog" hidden>${calculatorIcon}</button></div>
<label for="description">${copy.description}</label>
<input id="description" name="description" value="${escapeHtml(description)}" aria-describedby="description-limit">
<p id="description-limit" class="muted">${copy.descriptionHelp}</p>
${tagPicker(copy, tags, shop)}
</div>
<fieldset class="checkout-method">
<legend>${copy.paymentMethod}</legend>
<input id="method-paynow" type="radio" name="payment_method" value="paynow"${paymentMethod === 'paynow' ? ' checked' : ''}>
<label for="method-paynow">${copy.paymentMethods.paynow}</label>
<input id="method-cash" type="radio" name="payment_method" value="cash"${paymentMethod === 'cash' ? ' checked' : ''}>
<label for="method-cash">${copy.paymentMethods.cash}</label>
<button class="primary"><span class="submit-paynow">${copy.generate}</span><span class="submit-cash">${copy.recordCash}</span></button>
</fieldset>
</form>${saleCalculatorDialog(copy)}</section>${payments ? recentPayments(locale, payments) : ''}</div>`
}`,
    '/',
    shop,
    nonce,
    fragment
  );
}

const timestampOptions = {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Singapore',
} as const;
const timestamp: Record<Locale, Intl.DateTimeFormat> = {
  'en-SG': new Intl.DateTimeFormat('en-SG', timestampOptions),
  'zh-Hans-SG': new Intl.DateTimeFormat('zh-Hans-SG', timestampOptions),
  'ms-SG': new Intl.DateTimeFormat('ms-SG', timestampOptions),
  'ta-SG': new Intl.DateTimeFormat('ta-SG', timestampOptions),
};

export function reportPage(
  locale: Locale,
  shop: Shop,
  query: ReportQuery,
  report: ShopReport,
  tagChoices: { id: string; label: string }[]
) {
  const copy = messages[locale];
  const { size, status, sort, direction } = query;
  const current = report.page;
  const pages = Math.max(1, Math.ceil(report.count / size));
  const link = (updates: Partial<ReportQuery>) =>
    escapeHtml(reportPath(shop.id, { ...query, page: current, ...updates }));
  const statuses = {
    all: copy.reportAll,
    pending: copy.pending,
    confirmed: copy.reportReceived,
    voided: copy.voided,
  };
  const labels = {
    billed: copy.reportBilledAt,
    reference: copy.reference,
    amount: copy.amount,
    status: copy.reportStatus,
    confirmed: copy.reportConfirmedAt,
  };
  const [billed, reference, amount, statusHeader, confirmed] = reportSorts.map((column) => {
    const active = sort === column;
    const next = active && direction === 'asc' ? 'desc' : 'asc';
    const ariaSort = active
      ? ` aria-sort="${direction === 'asc' ? 'ascending' : 'descending'}"`
      : '';
    const arrow = active
      ? ` <span aria-hidden="true">${direction === 'asc' ? '↑' : '↓'}</span>`
      : '';
    return `<th scope="col"${ariaSort}><a href="${link({ sort: column, direction: next, page: 1 })}">${labels[column]}${arrow}</a></th>`;
  });
  const time = (date: Date) =>
    `<time datetime="${date.toISOString()}">${escapeHtml(timestamp[locale].format(date))}</time>`;
  const rows = report.rows.map((row) => {
    const label = statuses[row.status === 'received' ? 'confirmed' : row.status];
    return `<tr><td>${time(row.created_at)}</td><td><a href="/payments/${row.reference}">${row.reference}</a></td>
<td class="description">${escapeHtml(row.description ?? '')}</td><td class="report-money">${formatCents(row.amount_cents)}</td>
<td><span class="badge ${row.status}">${label}</span></td><td>${row.received_at ? time(row.received_at) : '—'}</td>${(['created', 'confirmed', 'voided'] as const).map((role) => `<td>${escapeHtml(reportPerson(row, role, true, copy.unnamedShopkeeper) ?? '—')}</td>`).join('')}<td>${copy.paymentMethods[row.payment_method]}</td><td>${tagBadges(row.tags)}</td></tr>`;
  });
  const option = (value: string | number, label: string | number, selected: boolean) =>
    `<option value="${value}"${selected ? ' selected' : ''}>${label}</option>`;

  return page(
    locale,
    copy.reports,
    `<section class="card report" aria-labelledby="report-title">
<h1 id="report-title">${copy.reports}</h1>
<dl class="report-totals"><div><dt>${copy.reportBilled}</dt><dd>SGD ${reportAmount(report.billed)}</dd></div>
<div><dt>${copy.reportConfirmed}</dt><dd>SGD ${reportAmount(report.confirmed)}</dd></div></dl>
<p class="muted">${copy.reportTotalsHelp}</p>
<form method="get" action="/reports" class="report-filters">
${shopField(shop)}<input type="hidden" name="sort" value="${sort}"><input type="hidden" name="direction" value="${direction}">
<div><label for="report-from">${copy.reportFrom}</label><input id="report-from" type="date" name="from" value="${query.from}" aria-describedby="report-date-help" required></div>
<div><label for="report-to">${copy.reportTo}</label><input id="report-to" type="date" name="to" value="${query.to}" aria-describedby="report-date-help" required></div>
<div><label for="report-status">${copy.reportStatus}</label><select id="report-status" name="status">${reportStatuses.map((value) => option(value, statuses[value], value === status)).join('')}</select></div>
<div><label for="report-size">${copy.reportSize}</label><select id="report-size" name="size">${reportPageSizes.map((value) => option(value, value, value === size)).join('')}</select></div>
${
  tagChoices.length
    ? `<details class="report-tag-filter"${query.tags?.length ? ' open' : ''}>
<summary>${copy.reportTags}${query.tags?.length ? ` (${query.tags.length})` : ''}</summary>
<div>${tagChoices.map(({ id, label }) => `<label><input type="checkbox" name="tag" value="${escapeHtml(id)}"${query.tags?.includes(id) ? ' checked' : ''}>${escapeHtml(label)}</label>`).join('')}</div></details>`
    : ''
}
<button>${copy.reportApply}</button></form>
<div class="report-actions"><p id="report-date-help" class="muted">${copy.reportDateHelp}</p>
<a href="${escapeHtml(reportPath(shop.id, query, true))}">${copy.reportDownload}</a></div>
${
  rows.length
    ? `<div class="report-table" role="region" aria-labelledby="report-title" tabindex="0"><table>
<thead><tr>${billed}${reference}<th scope="col">${copy.reportDescription}</th>${amount}${statusHeader}${confirmed}<th scope="col">${copy.createdBy}</th><th scope="col">${copy.reportConfirmedBy}</th><th scope="col">${copy.voidedBy}</th><th scope="col">${copy.paymentMethod}</th><th scope="col">${copy.reportTags}</th></tr></thead>
<tbody>${rows.join('')}</tbody></table></div>`
    : `<p>${copy.reportEmpty}</p>`
}
${
  pages > 1
    ? `<nav class="report-pagination" aria-label="${copy.reports}">
${current > 1 ? `<a href="${link({ page: current - 1 })}" rel="prev">${copy.reportPrevious}</a>` : ''}
<span>${copy.reportPage(current, pages)}</span>
${current < pages ? `<a href="${link({ page: current + 1 })}" rel="next">${copy.reportNext}</a>` : ''}</nav>`
    : ''
}
</section>`,
    true,
    reportPath(shop.id, { ...query, page: current }),
    shop
  );
}

export function paymentPage(
  locale: Locale,
  payment: Payment,
  {
    error,
    editAmount,
    editDetails,
    qrSvg,
    shop,
    people,
    nonce,
    photo,
    fragment = false,
  }: {
    shop?: Shop | undefined;
    people?: Map<string, Person> | undefined;
    /** Undefined when photo storage is off; otherwise whether the payment has a photo. */
    photo?: boolean | undefined;
    error?: string;
    editAmount?: string;
    editDetails?: PaymentDetailsDraft;
    qrSvg?: string | undefined;
    nonce?: string | undefined;
    fragment?: boolean;
  } = {}
) {
  const copy = messages[locale];
  const frozen = shop?.is_active === false;
  const active = payment.payment_method === 'paynow' && payment.status === 'pending' && !frozen;
  const reference = escapeHtml(payment.reference);
  const amount = formatCents(payment.amount_cents);
  const who = (label: string, id: string | null) => {
    const person = id ? people?.get(id) : undefined;
    return person
      ? `<dt>${label}</dt><dd>${escapeHtml(person.name ?? person.email ?? copy.unnamedShopkeeper)}</dd>`
      : '';
  };
  const actors = [
    who(copy.createdBy, payment.created_by),
    who(copy.receivedBy, payment.received_by),
    who(copy.voidedBy, payment.voided_by),
  ].join('');
  const details = `<div class="payment-meta"><p class="badge ${payment.status}">${copy[payment.status]}</p>
<p class="reference">${copy.paymentMethod} · <strong>${copy.paymentMethods[payment.payment_method]}</strong></p>
<p class="reference">${copy.reference} <strong>${reference}</strong></p>
${tagBadges(payment.tags)}</div>`;
  const revision = `<input type="hidden" name="revision" value="${payment.revision}">${shopField(shop)}`;
  // One form edits the amount (pending PayNow only), the description and the tags.
  const editor =
    !frozen && payment.status !== 'voided'
      ? `<details class="payment-edit"${editDetails || editAmount !== undefined ? ' open' : ''}>
<summary>${copy.editDetails}</summary>
<form method="post" action="/payments/${reference}/details">${revision}
${
  active
    ? `<label for="edit-amount">${copy.newAmount}</label>
<input id="edit-amount" name="amount" inputmode="decimal" maxlength="12" required value="${escapeHtml(editAmount ?? amount)}">
`
    : ''
}<label for="edit-description">${copy.description}</label>
<input id="edit-description" name="description" value="${escapeHtml(editDetails?.description ?? payment.description ?? '')}">
${tagPicker(copy, editDetails?.tags ?? payment.tags?.join('\n') ?? '', shop)}
<button>${copy.saveDetails}</button>
</form></details>`
      : '';
  const photoImage = photo
    ? `<figure class="payment-photo"><img src="/payments/${reference}/photo" alt="${escapeHtml(copy.paymentPhotoAlt)}"></figure>`
    : '';
  const photoControls =
    photo !== undefined && !frozen && payment.status !== 'voided'
      ? `<details class="payment-edit"><summary>${photo ? copy.replacePhoto : copy.addPhoto}</summary>
<form method="post" action="/payments/${reference}/photo" enctype="multipart/form-data">${shopField(shop)}
<label for="photo-file">${copy.photoLabel}</label>
<input id="photo-file" type="file" name="photo" accept="image/jpeg,image/png,image/webp" required>
<p class="muted">${copy.photoNote}</p>
<button>${copy.savePhoto}</button>
</form>${photo ? `<form method="post" action="/payments/${reference}/photo/remove">${shopField(shop)}<button class="quiet-button">${copy.removePhoto}</button></form>` : ''}</details>`
      : '';
  const receivedOn =
    payment.payment_method === 'cash'
      ? copy.cashReceivedOn
      : shop
        ? copy.memberReceivedOn
        : copy.receivedOn;
  return counterView(
    locale,
    copy.payment,
    `<section class="card payment">
<div class="store-name">${escapeHtml(payment.merchant_name)}</div>
<h1 class="total"><span>SGD</span> ${amount}</h1>
${payment.description ? `<p class="description">${escapeHtml(payment.description)}</p>` : ''}
${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ''}
${
  active
    ? `<div class="payment-qr" role="img" aria-label="${escapeHtml(copy.scanQr(amount))}">${qrSvg ?? ''}</div>
${payment.recipient_name ? `<p class="recipient">${escapeHtml(payment.recipient_name)}</p><p class="muted">${copy.checkRecipient}</p>` : ''}
${payment.original_amount_cents === null ? '' : `<p class="muted">${copy.replacementQr}</p>`}
<p class="muted">${copy.checkBank}</p>
<form method="post" action="/payments/${reference}/receive">${revision}<button class="primary">${copy.markReceived}</button></form>
${details}
${photoImage}
${actors ? `<dl class="actors">${actors}</dl>` : ''}
${editor}${photoControls}
<div class="payment-links"><a href="/">${copy.backToCheckout}</a><a href="/payments/${reference}/void">${copy.voidPayment}</a></div>`
    : `${details}
${photoImage}
${actors ? `<dl class="actors">${actors}</dl>` : ''}
${
  payment.status === 'pending'
    ? `<p class="muted" role="status">${copy.inactiveNotice}</p>${editor}${photoControls}<a class="button primary" href="/">${copy.backToCheckout}</a>`
    : `<p class="muted">${escapeHtml(payment.status === 'voided' ? copy.voidedOn(timestamp[locale].format(payment.voided_at!)) : receivedOn(timestamp[locale].format(payment.received_at!)))}</p>
${editor}${photoControls}<a class="button primary" href="/">${copy.newSale}</a>`
}`
}
</section>`,
    `/payments/${payment.reference}`,
    shop,
    nonce,
    fragment
  );
}

export function voidPaymentPage(locale: Locale, payment: Payment, shop?: Shop) {
  const copy = messages[locale];
  const reference = escapeHtml(payment.reference);
  return page(
    locale,
    copy.voidPayment,
    `<section class="card single">
<h1>${copy.confirmVoidHeading}</h1>
<p>SGD ${formatCents(payment.amount_cents)} · ${reference}</p>
<p>${copy.voidExplanation}</p>
<form method="post" action="/payments/${reference}/void">
<input type="hidden" name="revision" value="${payment.revision}">${shopField(shop)}
<button>${copy.confirmVoid}</button> <a href="/payments/${reference}">${copy.keepPayment}</a>
</form></section>`,
    true,
    `/payments/${payment.reference}/void`,
    shop
  );
}

export const stylesheet = `
@font-face{font-family:Geist;font-style:normal;font-weight:100 900;font-display:swap;src:url(${posFont.path}) format('woff2')}
:root{font-family:Geist,system-ui,sans-serif;font-variant-numeric:tabular-nums;color:#20172b;background:#f6f3f8;line-height:1.5;--accent:#652a88;--line:#e6deed}
*,*::before,*::after{box-sizing:border-box}
body{margin:0;--checkout-toggle-size:44px} header{background:#fff;border-bottom:1px solid var(--line)}
.topbar{max-width:72rem;margin:auto;display:flex;align-items:flex-start;gap:.75rem;padding:.75rem clamp(.75rem,3.5vw,2.5rem)}
.header-row{flex:1;min-width:0;display:flex;align-items:center;flex-wrap:wrap;gap:.75rem 1rem}
.brand{display:inline-flex;align-items:center;min-width:0;min-height:2.5rem}
.brand img{display:block;width:clamp(8.5rem,40vw,10.625rem);max-width:100%;height:auto}
nav,.language-switch{display:flex;align-items:center;flex-wrap:wrap;gap:clamp(.75rem,3vw,1.5rem);font-size:.9rem}
.account-nav{min-width:0;gap:.5rem .75rem}
.header-menus{position:relative;display:flex;flex:none;align-items:center;gap:.5rem;font-size:.9rem}
.language-menu,.text-size-menu,.shop-menu summary{position:relative}
.header-menus summary,.profile-link{display:flex;align-items:center;justify-content:center;gap:.25rem;min-height:2.5rem;padding:0 .75rem;border:1px solid var(--line);border-radius:.75rem;color:var(--accent);font-weight:600;cursor:pointer;list-style:none}
.header-menus summary::-webkit-details-marker{display:none}.header-menus summary:focus-visible{outline:3px solid #9f6bbe;outline-offset:3px}
.language-menu .language-switch,.text-size-menu .language-switch{position:absolute;right:0;top:calc(100% + .35rem);z-index:2;flex-direction:column;align-items:stretch;gap:.25rem;min-width:9rem;padding:.25rem;background:#fff;border:1px solid var(--line);border-radius:.75rem;box-shadow:0 8px 24px #20172b1f}
.shop-options{position:absolute;inset-inline-end:0;top:calc(100% + .35rem);z-index:2;display:grid;gap:.25rem;width:min(18rem,calc(100vw - 2rem));max-height:min(21rem,55dvh);overflow-y:auto;padding:.5rem;background:#fff;border:1px solid var(--line);border-radius:.75rem;box-shadow:0 8px 24px #20172b1f}
.shop-options .shop-choice{overflow-wrap:anywhere;justify-content:flex-start;display:block}
.all-shops{display:flex;align-items:center;min-height:2.75rem;padding:.25rem .5rem;border-top:1px solid var(--line)}
.shop-tooltip{display:none;position:absolute;z-index:3;top:calc(100% + .3rem);inset-inline-start:0;padding:.25rem .5rem;border-radius:.5rem;background:#36154d;color:#fff;white-space:nowrap;pointer-events:none}
.shop-menu:not([open]) summary:is(:hover,:focus-visible) .shop-tooltip{display:block}
.language-switch button{justify-content:flex-start;padding-inline:.5rem}.language-switch [aria-pressed="true"]{background:#f3edf7}
.shop-list{display:grid;gap:.75rem;margin-bottom:1.25rem}.shop-list form{margin:0}.shop-choice{width:100%;min-height:2.75rem;background:#f3edf7;color:var(--accent);border:1px solid var(--line);justify-content:flex-start;text-align:left}.shop-choice:hover{background:#e9dff1}.shop-choice[aria-current=true]{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.members{list-style:none;margin:0 0 1.25rem;padding:0}.members li{display:flex;justify-content:space-between;align-items:center;gap:.75rem;padding:.75rem 0;border-top:1px solid var(--line)}.members small{display:block;color:#645a70;overflow-wrap:anywhere}.badge.you{background:#f3edf7;color:var(--accent);margin:0 0 0 .25rem}.quiet-button{background:#f3edf7;color:var(--accent);white-space:nowrap}.team{margin-top:0}#invite-copy{display:flex;flex-wrap:wrap;gap:.5rem}#invite-copy input{flex:1 1 12rem;min-inline-size:0;margin:0}#invite-copy button{margin:0}
.actors{display:grid;grid-template-columns:auto auto;justify-content:center;gap:.125rem .75rem;margin:0 0 1rem;font-size:.9rem;text-align:left}.actors dt{color:#645a70}.actors dd{margin:0;overflow-wrap:anywhere}
.text-size-icon{font-weight:600;line-height:1}.text-size-icon small{font-size:.75em}
html[data-text=large]{font-size:125%}html[data-text=larger]{font-size:150%}
.icon{flex:none;width:1.1em;height:1.1em}
main{max-width:72rem;margin:auto;padding:clamp(1rem,5vw,3rem)}
.checkout-main{padding-block-start:1rem}
#counter-status{position:fixed;z-index:2;inset-inline:1rem;inset-block-end:1rem;width:fit-content;max-width:calc(100% - 2rem);margin-inline:auto;padding:.5rem 1rem;background:#fff;color:#20172b;border:1px solid var(--line);border-radius:.75rem;box-shadow:0 2px 10px #20172b26}
#counter-status p{margin:0}#counter-status :is(a,button):not([hidden]){margin:.5rem .5rem 0 0}
#counter-status button[hidden]{display:none}
.checkout-header{position:relative;max-width:72rem;margin:auto}
header:has(>.checkout-header:not([open])){background:transparent;border-bottom:0}
.checkout-header:not([open]) .checkout-header-toggle{
  position:absolute;z-index:1;inset-block-start:1.375rem;inset-inline-end:calc(clamp(1rem,5vw,3rem) + .5rem);
  border:1px solid var(--line);border-radius:.75rem;background:#fff;box-shadow:0 2px 6px #20172b26
}
header:has(>.checkout-header:not([open]))+.checkout-main .checkout :is(.store-name,h1){
  margin-inline-end:calc(var(--checkout-toggle-size) + .5rem)
}
header:has(>.checkout-header:not([open]))+.checkout-main .payment :is(.store-name,.total){
  margin-inline:calc(var(--checkout-toggle-size) + .5rem)
}
.checkout-header[open]{padding-inline:0 calc(var(--checkout-toggle-size) + .5rem)}
.checkout-header-toggle{
  display:flex;align-items:center;justify-content:center;gap:.5rem;margin-inline-start:auto;
  width:max-content;min-width:var(--checkout-toggle-size);min-height:var(--checkout-toggle-size);
  padding-inline:.75rem;color:var(--accent);font-size:.9rem;font-weight:600;cursor:pointer;list-style:none
}
.checkout-header-toggle::-webkit-details-marker{display:none}
.checkout-header-toggle:focus-visible{outline:3px solid #9f6bbe;outline-offset:-3px;border-radius:.75rem}
.checkout-header-chevron{width:.55rem;height:.55rem;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(45deg);margin-block-end:.25rem}
.checkout-header-hide,.checkout-header[open] .checkout-header-show{display:none}
.checkout-header[open] .checkout-header-hide,.checkout-header:not([open]) .checkout-header-show{display:block;position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.checkout-header[open] .checkout-header-toggle{position:absolute;inset-inline-end:.4rem;inset-block-start:50%;transform:translateY(-50%);border:1px solid var(--line);border-radius:.75rem}
.checkout-header[open] .checkout-header-chevron{transform:rotate(225deg);margin-block: .25rem 0}
h1,h2,h3,strong,th,label{font-weight:600}h1,h2,p{margin:0 0 1rem}h1{font-size:clamp(1.7rem,4vw,2.7rem);line-height:1.12;letter-spacing:-.04em}h2{font-size:1.1rem;letter-spacing:-.015em}
[tabindex='-1']:focus{outline:none}.site-footer{margin:1.5rem 0 .5rem;padding-inline:1rem;text-align:center;font-size:.8125rem;color:#645a70}.site-footer span{display:block}.site-footer a{color:inherit;text-decoration:underline}.site-footer .site-disclaimer{margin-top:1rem;font-size:.75rem;color:#746a80}a{color:var(--accent)}a:focus-visible,button:focus-visible,input:focus-visible{outline:3px solid #9f6bbe;outline-offset:3px}
.card{background:#fff;border:1px solid var(--line);border-radius:1.5rem;padding:clamp(1.25rem,4vw,2.5rem);min-width:0}
.checkout{padding-block:1rem}
.landing{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);max-width:66rem;margin:clamp(.5rem,4vh,2rem) auto 0;border:1px solid var(--line);border-radius:1.5rem;overflow:hidden;background:#fff}
.landing-intro{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;background:#36154d;color:#fff;padding:clamp(1.5rem,5vw,3.75rem)}
.landing-intro h1{font-size:clamp(2.25rem,6vw,4.15rem);line-height:1.06;letter-spacing:-.055em;margin-bottom:1rem;text-wrap:balance}
.landing-intro p{color:#f1e6f7;max-width:34ch;font-size:clamp(1rem,2vw,1.2rem);margin-bottom:1.75rem}
.landing-intro .landing-sign-in{min-height:3rem;background:#fff;color:#4d2068;max-width:100%;text-align:center}.landing-intro .landing-sign-in:hover{background:#f3eaf8}
.landing-steps{padding:clamp(1.5rem,4.5vw,3.25rem)}.landing-steps h2{font-size:1.55rem;line-height:1.2;margin-bottom:1rem}
.landing-steps ol{margin:0;padding-inline-start:1.5rem}.landing-steps li{padding:.75rem 0 .75rem .25rem}.landing-steps li+li{border-top:1px solid var(--line)}
.landing-steps li::marker{color:var(--accent);font-weight:600}.landing-steps h3{font-size:1rem;line-height:1.35;margin:0 0 .25rem}
.landing-steps li p,.landing-reports{margin:0;color:#645a70}.landing-reports{margin-top:.75rem;padding-top:1rem;border-top:1px solid var(--line)}
@media(max-width:720px){.landing{grid-template-columns:1fr}.landing-intro h1{text-wrap:wrap}}
.single{max-width:34rem;margin:3vh auto} .muted{color:#645a70}.error{color:#962139;font-weight:600}
label{display:block;font-weight:600;margin-bottom:.5rem}input:not([type=checkbox]){width:100%;padding:.75rem 1rem;border:1px solid #a69ab2;border-radius:.75rem;font:inherit;color:inherit;margin-bottom:1rem}
button,.button{display:inline-flex;align-items:center;justify-content:center;min-height:2.85rem;border:0;border-radius:.75rem;padding:.75rem 1rem;background:var(--accent);color:white;font:inherit;font-weight:600;text-decoration:none;cursor:pointer}
.confirm{display:flex;align-items:baseline;gap:.5rem;margin-bottom:1rem;font-weight:400}
.workspace{display:grid;grid-template-columns:minmax(0,1fr);gap:clamp(1rem,4vw,2rem)}
.checkout-form{display:grid;grid-template-columns:minmax(0,1fr);align-items:start;gap:clamp(1rem,3vw,2rem)}
@media(min-width:768px){
  .checkout-form{grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr))}
}
.payment{max-width:31rem;margin:0 auto;padding-block:1rem}.recent{padding:clamp(1.25rem,3vw,1.75rem)}.recent ul{list-style:none;margin:0;padding:0}
.recent li+li{border-top:1px solid var(--line)}.recent a{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.75rem .25rem;text-decoration:none;color:inherit}
.recent a>span:first-child{min-width:0;overflow-wrap:anywhere}.recent .badge{flex:none}.recent a:hover strong{text-decoration:underline}.recent small{display:block;color:#645a70}.recent .badge{margin:0}
.active-shop{max-width:min(15rem,100%);overflow-wrap:anywhere;font-size:1.15rem;font-weight:600}.store-name{font-size:.88rem;letter-spacing:.04em;font-weight:600;color:#645a70;margin-bottom:.75rem;overflow-wrap:anywhere}
@media(orientation:portrait) and (max-width:660px){
  .topbar{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;row-gap:.25rem;padding-block:.5rem}
  .header-row{display:contents}
  .brand{grid-area:1/1;justify-self:start}
  .header-menus{grid-area:1/2}
  .account-nav{grid-column:1/-1}
  .account-nav{row-gap:.25rem}
  html[data-text=larger] .header-menus{grid-area:2/1/3/-1;justify-self:end}
  html[data-text=larger] .account-nav{grid-row:3}
}
@media(orientation:landscape){
  .topbar{align-items:center}
  .header-row{flex-wrap:nowrap;overflow-x:auto;padding:.25rem;scrollbar-width:thin}
  .header-row>*{flex:none}
  .account-nav{flex-wrap:nowrap;white-space:nowrap}
  .active-shop{max-width:none;white-space:nowrap}
}
@media(orientation:portrait) and (max-width:440px){
  .checkout-header[open]{padding:0}
  .checkout-header[open] .checkout-header-toggle{inset-block-start:.4rem;inset-inline-end:.75rem;transform:none}
  .checkout-header .topbar{grid-template-columns:minmax(0,1fr);padding-block-start:.5rem}
  .checkout-header .brand{max-width:calc(100% - var(--checkout-toggle-size) - .5rem)}
  .checkout-header .header-menus,html[data-text=larger] .checkout-header .header-menus{grid-area:2/1;justify-self:end}
  .checkout-header .account-nav{grid-row:3}
}
.amount-field{display:flex;align-items:center;border:1px solid #a69ab2;border-radius:.75rem;padding:0 1rem;margin-bottom:1.25rem;gap:.5rem}
.checkout-amount{display:flex;align-items:stretch;gap:.5rem;margin-bottom:1.25rem}
.checkout-amount .amount-field{flex:1;min-inline-size:0;margin-bottom:0}
#open-sale-calculator{flex:none;align-self:stretch;inline-size:3.5rem;min-inline-size:44px;min-block-size:44px;padding:.5rem;border-radius:.75rem;color:var(--accent);background:#f3edf7;border:1px solid var(--line)}
#open-sale-calculator .icon{width:clamp(1.4rem,60%,2.5rem);height:auto}
#open-sale-calculator[hidden]{display:none}
@media(max-width:440px){#open-sale-calculator{inline-size:44px}}
.sale-calculator{width:min(calc(100% - 1rem),24rem);max-width:none;max-height:calc(100% - 1rem);overflow-y:auto;border:1px solid var(--line);border-radius:1rem;background:white;color:inherit;padding:clamp(.75rem,3vw,1.25rem)}
.sale-calculator::backdrop{background:#20172b80}
.calculator-display{background:#f6f3f8;border-radius:.75rem;padding:.5rem .75rem;text-align:end;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.calculator-display span,.calculator-display output{display:block}.calculator-display output{font-weight:600}
.calculator-display [data-entry],.calculator-display output{height:1.5em;line-height:1.5em;overflow:hidden;white-space:nowrap}
.calculator-display [data-entry]{display:flex;justify-content:flex-end}
.calculator-result{display:grid}
.calculator-result>*{grid-area:1/1;align-self:start;margin:0}
.calculator-status{color:#962139;font-size:.8rem;line-height:1.3}
.calculator-status-sizer{display:grid;visibility:hidden;pointer-events:none}.calculator-status-sizer>span{grid-area:1/1}
.calculator-display:has([data-status]:not(:empty)) output{visibility:hidden}
html,.sale-calculator,.sale-calculator button{touch-action:manipulation}
.calculator-keys,.calculator-edits,.calculator-actions{display:grid;gap:.25rem;margin-top:.5rem}
.calculator-keys{grid-template-columns:repeat(4,minmax(0,1fr))}
.calculator-edits,.calculator-actions{grid-template-columns:repeat(2,minmax(0,1fr))}
.sale-calculator button{min-width:0;min-height:44px;padding:.25rem;overflow-wrap:anywhere}
.calculator-keys button,.calculator-edits button{background:#f3edf7;color:var(--accent)}
.calculator-actions button[data-cancel]{background:#e7e5ea;color:var(--accent)}
.calculator-actions button:disabled{opacity:.55;cursor:default}
@media(hover:hover){
button:hover,.button:hover{background:#4d2068}
.quiet-button:hover,#open-sale-calculator:hover,.calculator-keys button:hover,.calculator-edits button:hover{background:#e9dff1}
.calculator-actions button[data-cancel]:hover{background:#dbd8e0}
}
.quiet-button:active,#open-sale-calculator:active,.calculator-keys button:active,.calculator-edits button:active,.calculator-actions button[data-cancel]:active{background:var(--accent);color:#fff}
.amount-field:focus-within{outline:3px solid #9f6bbe;outline-offset:2px}
.amount-field span{font-size:.9rem;font-weight:600;color:#645a70}.amount-field input:not([type=checkbox]){border:0;margin:0;outline:0;font-size:clamp(2rem,8vw,3.35rem);font-weight:600;letter-spacing:-.05em;padding:.5rem 0;min-width:0}
.primary{width:100%}.payment{text-align:center}.payment-qr{display:block;margin:1rem auto;width:min(100%,304px);padding:.5rem;border:1px solid var(--line);border-radius:1rem;background:white}.payment-qr svg{display:block;width:100%;height:auto}
.report-tag-filter{align-self:center}
.report-tag-filter div{max-height:12rem;overflow:auto}.report-tag-filter label{display:flex;gap:.5rem;align-items:baseline;overflow-wrap:anywhere}
.tag-picker{margin-block:.5rem;text-align:start}
.tag-picker textarea{inline-size:100%;font:inherit;padding:.5rem;border:1px solid var(--line);border-radius:.5rem}
.tag-picker input:not([type=checkbox]){margin-block-end:.5rem}
.tag-picker [data-tag-choices]{max-height:11rem;overflow:auto}
.tag-picker [data-tag-message]{margin:0;color:#962139}
.tag-options,.payment-tags{display:flex;flex-wrap:wrap;gap:.25rem}
.tag-options{margin-block:.25rem}.tag-options button,.payment-tag{padding:.25rem .5rem;background:#f3edf7;color:var(--accent);border-radius:.5rem;overflow-wrap:anywhere}
.tag-options button{max-inline-size:100%;min-height:44px}.tag-options button:is(:hover,:active){background:var(--accent);color:white}
.payment-tags{margin-block:.25rem}.payment .payment-tags{justify-content:center}.payment-tag{font-size:.8rem}
.checkout-method{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem;min-inline-size:0;margin:0;padding:0;border:0}
.checkout-method legend{font-weight:600;margin-bottom:.5rem}
.checkout-method input[type=radio]{position:absolute;inline-size:1px;block-size:1px;opacity:0;margin:0;padding:0}
.checkout-method label{display:grid;place-items:center;min-height:2.85rem;margin:0;padding:.5rem;text-align:center;cursor:pointer;border:1px solid #a69ab2;border-radius:.75rem;color:var(--accent)}
.checkout-method input:checked+label{background:#f3edf7;border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.checkout-method input:focus-visible+label{outline:3px solid #9f6bbe;outline-offset:2px}
.checkout-method button{grid-column:1/-1;margin-top:.25rem}
#method-paynow:checked~button .submit-cash,#method-cash:checked~button .submit-paynow{display:none}
.badge{display:inline-block;border-radius:1.5rem;padding:.25rem .75rem;font-size:.78rem;font-weight:600;margin:0 0 .75rem}
.pending{background:#fff0ce;color:#735300}.received{background:#def3e6;color:#23563a}.total{font-size:clamp(2.1rem,9vw,3.5rem);margin:0 0 .5rem;font-variant-numeric:tabular-nums}
.total span{font-size:.45em;letter-spacing:0}.reference{color:#645a70;font-size:.85rem;margin-bottom:.5rem}.reference strong{letter-spacing:.07em;color:#20172b}
.description{overflow-wrap:anywhere;font-size:1.1rem}.recipient{font-size:1.3rem;font-weight:600;margin:.5rem 0 .25rem;overflow-wrap:anywhere}.payment-meta{margin:1rem 0 .5rem}.payment-meta p{margin-bottom:.5rem}
.payment-photo{margin:1rem 0}.payment-photo img{display:block;max-width:100%;height:auto;border-radius:.75rem;border:1px solid var(--line)}.payment-edit{margin:1rem 0;text-align:left}.payment-edit input[type=file]{max-width:100%}.payment-edit+.payment-links{margin-top:0}.payment-edit summary{cursor:pointer;color:var(--accent)}.payment-edit form{margin:.75rem 0 0}
.payment-links{display:flex;justify-content:space-between;gap:1rem;margin-top:1rem}.voided{background:#eee7f1;color:#55475c}
.report-totals,.report-filters{display:flex;flex-wrap:wrap;gap:1rem;align-items:end}.report-totals div{flex:1 1 12rem;padding:1rem;background:#f6f3f8;border-radius:.75rem}.report-totals dd{font-size:1.5rem;font-weight:600;margin:0;font-variant-numeric:tabular-nums}
.report-filters{margin-bottom:.5rem}.report-filters input[type=date],.report-filters select{min-height:2.85rem;margin:0;padding:.5rem;border:1px solid #a69ab2;border-radius:.75rem;background:#fff;color:inherit;font:inherit}
.report-table{overflow-x:auto}.report-table table{border-collapse:collapse;width:100%;text-align:left}.report-table th,.report-table td{padding:.75rem .5rem;border-bottom:1px solid var(--line);vertical-align:top}.report-table th,.report-table time,.report-money{white-space:nowrap}.report-table .description{min-width:8rem;white-space:pre-wrap}.report-table .badge{margin:0}
.report-pagination{margin-top:1rem}.report-actions{display:flex;align-items:baseline;justify-content:space-between;gap:.75rem;flex-wrap:wrap;margin-bottom:1rem}.report-actions p{margin:0}
.quiet{background:transparent;color:var(--accent);padding:.125rem}.quiet:hover{background:#f3edf7}
.danger{background:#962139}.danger:hover{background:#7a1a2e}.badge.inactive{background:#efe9f3;color:#645a70;margin:0 0 0 .25rem}.visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.tag-list{list-style:none;padding:0;margin:0 0 1rem}.tag-list li{margin-block-end:.75rem}.tag-list form{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center}.tag-list input{flex:1 1 8rem;min-inline-size:0}.tag-manager button,.tag-manager .button{white-space:normal;max-width:100%;text-align:center}.manage form{margin-bottom:1rem}.manage button,.manage .button{white-space:normal;max-width:100%;text-align:center}
.profile-name{font-size:1.2rem;font-weight:600;overflow-wrap:anywhere}.profile-sign-out{min-height:max(44px,2.75rem);font-size:.85rem;text-decoration:underline}

.account-nav a{color:#645a70;text-decoration:none;font-weight:500}.account-nav a:is(:hover,:focus-visible){color:var(--accent);text-decoration:underline}
.account-nav a[aria-current=page],.account-nav .active-shop{color:#20172b;font-weight:600}
main:has(.report-table){max-width:90rem}.report-table{font-size:.875rem}.report-table th,.report-table td{padding-inline:.5rem}
.landing-sample{margin-top:2rem;width:min(100%,12rem);padding:1rem;background:#fff;color:#20172b;border-radius:1rem;text-align:center}
.landing-sample svg{display:block;width:100%;height:auto}.sample-amount{display:block;margin-top:.75rem;font-size:1.25rem;white-space:nowrap}.sample-label{display:block;color:#645a70;font-size:.75rem}
`;

const stylesheetVersion = createHash('sha256').update(stylesheet).digest('hex').slice(0, 16);
export const stylesheetPath = `/style.${stylesheetVersion}.css`;
