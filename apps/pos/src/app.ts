import { randomBytes, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  bmpToPng,
  detectProxyType,
  parseAmount,
  renderQrPng,
  renderQrSvg,
} from '@engineersftw/sg-payment-qr';
import express, { type Request, type Response } from 'express';
import { posFont, posIcon, posLogo, posPreview } from './brand';
import { type CounterReply, counterViewHeader, counterViewVersion } from './counter-view';
import { photoUpload } from './features';
import type { IdentityProvider } from './identity';
import { isLocale, type Locale, localeFromPreference, messages } from './locale';
import {
  normalizeTagKey,
  type PaymentDetailsDraft,
  parsePaymentTags,
  parseTagName,
} from './payment-tags';
import { payNowQrLogo } from './paynow-qr-logo';
import { imageType, type PhotoStorage } from './photo-storage';
import { readPhotoForm } from './photo-upload';
import { parseReportQuery, reportPath } from './report';
import { reportCsvHeader, reportCsvRow } from './report-csv';
import type { Payment, Person, PosRepository, Shop } from './repository';
import type { PaymentMethod } from './schema';
import { isTextSize, textSizeFromPreference } from './text-size';
import {
  checkoutPage,
  counterScript,
  counterScriptPath,
  deleteTagPage,
  inviteCreatedPage,
  inviteLandingPage,
  inviteOpenPage,
  invitePage,
  landingPage,
  page,
  paymentPage,
  profilePage,
  removeMemberPage,
  reportPage,
  resetSalesPage,
  shopsPage,
  storePage,
  stylesheet,
  stylesheetPath,
  type TagManagement,
  voidPaymentPage,
} from './view';
import { currentViewContext, withViewContext } from './view-context';

const sessionCookie = 'pos_session';
const attemptCookie = 'pos_login';
const languageCookie = 'pos_locale';
const textSizeCookie = 'pos_text_size';
const inviteCookie = 'pos_invite';
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const inviteLifetime = 24 * 60 * 60 * 1000;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const referencePattern = /^[A-Z2-7]{10}$/;
const sessionSeconds = 8 * 60 * 60;
const languageLifetime = 365 * 24 * 60 * 60 * 1000;
const immutableAssetCache = 'public, max-age=31536000, immutable';
const pagePolicy =
  "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const randomToken = () => randomBytes(32).toString('base64url');

const hasCounterView = (response: Response) => response.locals.counterView === true;

function sendCounterReply(response: Response, reply: string | CounterReply) {
  if (typeof reply === 'string') return response.send(reply);
  return response.set(counterViewHeader, counterViewVersion).json(reply);
}

function counterRedirect(response: Response, path: string) {
  return hasCounterView(response)
    ? sendCounterReply(response, { kind: 'navigate', path })
    : response.redirect(303, path);
}

function checkoutNonce(response: Response) {
  const nonce = randomToken();
  response.set(
    'Content-Security-Policy',
    `${pagePolicy}; script-src 'nonce-${nonce}'; connect-src 'self'`
  );
  return nonce;
}

function cookieValue(request: Request, name: string) {
  const prefix = `${name}=`;
  return request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

function cookie(request: Request, name: string) {
  const token = cookieValue(request, name);
  return token && tokenPattern.test(token) ? token : undefined;
}

function formValue(request: Request, field: string): string {
  const value: unknown = request.body?.[field];
  return typeof value === 'string' ? value : '';
}

function languageReturnPath(path: string) {
  if (path.startsWith('/reports?')) {
    const search = new URLSearchParams(path.slice('/reports?'.length));
    const params = Object.fromEntries(search);
    const query = parseReportQuery({ ...params, tag: search.getAll('tag') });
    if (params.shop && uuidPattern.test(params.shop) && query) {
      return reportPath(params.shop, query);
    }
  }
  if (
    ['/profile', '/store', '/shops', '/shops/new', '/invite', '/shop/invite'].includes(path) ||
    /^\/payments\/[A-Z2-7]{10}(?:\/void)?$/.test(path)
  )
    return path;
  return '/';
}

const requestShop = (response: Response): Shop | undefined => response.locals.shop;
class ShopChanged extends Error {}
class ShopInactive extends ShopChanged {}
class EditConflict extends Error {}

function requestLocale(response: Response): Locale {
  return response.locals.locale;
}

function requestError(response: Response, status: number, message: string, reopenReport = false) {
  const locale = requestLocale(response);
  const copy = messages[locale];
  if (hasCounterView(response)) {
    return sendCounterReply(response.status(status), { kind: 'blocked', message });
  }
  return response
    .status(status)
    .send(
      page(
        locale,
        copy.tryAgain,
        `<section class="card single"><h1>${copy.tryAgain}</h1><p>${message}</p><a href="${reopenReport ? '/reports' : '/'}">${reopenReport ? copy.reports : copy.returnToCheckout}</a></section>`,
        !!response.locals.owner,
        '/',
        requestShop(response)
      )
    );
}

async function paymentQrPng(payload: string) {
  return Buffer.from(await bmpToPng(await renderQrPng(payload, [], payNowQrLogo)));
}

async function sendPaymentPage(
  response: Response,
  payment: Payment,
  options?: {
    error?: string;
    editAmount?: string;
    editDetails?: PaymentDetailsDraft;
    people?: Map<string, Person>;
    photo?: boolean;
  }
) {
  let qrSvg: string | undefined;
  const nonce = checkoutNonce(response);
  if (payment.payment_method === 'paynow' && payment.status === 'pending') {
    try {
      qrSvg = renderQrSvg(payment.payload, payNowQrLogo);
    } catch {
      // Keep edit and void available if rendering the QR fails.
      console.error('POS QR rendering failed');
    }
  }
  return sendCounterReply(
    response,
    paymentPage(requestLocale(response), payment, {
      ...options,
      qrSvg,
      nonce,
      shop: requestShop(response),
      fragment: hasCounterView(response),
    })
  );
}

export function createApp(
  origin: string,
  repository: PosRepository,
  identity: IdentityProvider,
  sharedShops = false,
  build = 'dev',
  photos?: PhotoStorage
) {
  const app = express();
  const cookieOptions = {
    httpOnly: true,
    secure: origin.startsWith('https:'),
    sameSite: 'lax' as const,
    path: '/',
  };

  app.disable('x-powered-by');
  app.use((request, response, next) => {
    const counterRead =
      request.method === 'GET' && /^(?:\/|\/payments\/[A-Z2-7]{10})$/.test(request.path);
    const counterWrite =
      request.method === 'POST' &&
      /^\/payments\/(?:checkout|[A-Z2-7]{10}\/receive)$/.test(request.path);
    if (counterRead || counterWrite) {
      response.vary(counterViewHeader);
      response.locals.counterView = request.get(counterViewHeader) === counterViewVersion;
    }
    response.locals.locale = localeFromPreference(cookieValue(request, languageCookie));
    const textSize = textSizeFromPreference(cookieValue(request, textSizeCookie));
    response.set({
      'Cache-Control': 'no-store',
      'Content-Security-Policy': pagePolicy,
      'Referrer-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
    });
    withViewContext({ textSize }, next);
  });
  app.use((request, response, next) => {
    if (request.method === 'POST' && request.get('origin') !== origin) {
      requestError(response, 403, messages[requestLocale(response)].originRequired);
      return;
    }
    next();
  });
  app.use(express.urlencoded({ extended: false, limit: '8kb' }));
  app.get('/healthz', (_request, response) => {
    response.set('X-POS-Build', build).send('OK');
  });
  app.get('/style.css', (_request, response) => {
    response.type('css').send(stylesheet);
  });
  app.get(stylesheetPath, (_request, response) => {
    response.set('Cache-Control', immutableAssetCache).type('css').send(stylesheet);
  });
  app.get(counterScriptPath, (_request, response) => {
    response.set('Cache-Control', immutableAssetCache).type('js').send(counterScript);
  });
  for (const asset of [posLogo, posIcon, posPreview, posFont]) {
    app.get(asset.path, (_request, response) => {
      response.set('Cache-Control', immutableAssetCache).type(asset.type).send(asset.content);
    });
  }

  app.post('/language', (request, response) => {
    const locale = formValue(request, 'locale');
    if (isLocale(locale)) {
      response.cookie(languageCookie, locale, { ...cookieOptions, maxAge: languageLifetime });
    }
    return response.redirect(303, languageReturnPath(formValue(request, 'returnTo')));
  });

  app.post('/text-size', (request, response) => {
    const size = formValue(request, 'size');
    if (size === 'standard') response.clearCookie(textSizeCookie, cookieOptions);
    else if (isTextSize(size)) {
      response.cookie(textSizeCookie, size, { ...cookieOptions, maxAge: languageLifetime });
    }
    return response.redirect(303, languageReturnPath(formValue(request, 'returnTo')));
  });

  if (sharedShops) {
    app.get('/invite/open', (request, response, next) => {
      const token = request.query.token;
      if (typeof token !== 'string' || !tokenPattern.test(token)) return next();
      const nonce = randomToken();
      response.set('Content-Security-Policy', `${pagePolicy}; script-src 'nonce-${nonce}'`);
      response.set('Referrer-Policy', 'no-referrer');
      response.cookie(inviteCookie, token, { ...cookieOptions, maxAge: inviteLifetime });
      return response.send(inviteOpenPage(requestLocale(response), origin, nonce));
    });
    // Links issued earlier carry the token after "#", which only the browser can read.
    app.get('/invite/open', (request, response) => {
      const nonce = randomToken();
      response.set(
        'Content-Security-Policy',
        `${pagePolicy}; script-src 'nonce-${nonce}'; connect-src 'self'`
      );
      response.set('Referrer-Policy', 'no-referrer');
      response.send(
        inviteLandingPage(requestLocale(response), origin, nonce, !!cookie(request, inviteCookie))
      );
    });
    app.post('/invite/open', (request, response) => {
      const token = formValue(request, 'token');
      if (tokenPattern.test(token)) {
        response.cookie(inviteCookie, token, { ...cookieOptions, maxAge: inviteLifetime });
      } else {
        response.clearCookie(inviteCookie, cookieOptions);
      }
      response.redirect(303, '/invite');
    });
  }

  app.get('/auth/google', async (_request, response) => {
    const token = randomToken();
    const attempt = { state: randomToken(), nonce: randomToken(), verifier: randomToken() };
    const destination = await identity.authorize(attempt);
    await repository.saveAttempt(token, attempt);
    response.cookie(attemptCookie, token, { ...cookieOptions, maxAge: 600_000 });
    response.redirect(303, destination.href);
  });

  app.get('/auth/callback', async (request, response) => {
    const locale = requestLocale(response);
    const copy = messages[locale];
    const token = cookie(request, attemptCookie);
    response.clearCookie(attemptCookie, cookieOptions);
    const callback = new URL('/auth/callback', origin);
    callback.search = new URLSearchParams(new URL(request.originalUrl, origin).search).toString();
    const state = callback.searchParams.get('state');
    const attempt = token && state ? await repository.takeAttempt(token, state) : undefined;
    const invalid = () =>
      response
        .status(400)
        .send(
          page(
            locale,
            copy.signInFailed,
            `<section class="card single"><h1>${copy.signInFailed}</h1><a href="/">${copy.returnToSignIn}</a></section>`
          )
        );
    if (!attempt) return invalid();
    let account: Awaited<ReturnType<IdentityProvider['identify']>>;
    try {
      account = await identity.identify(callback, attempt);
    } catch {
      return invalid();
    }
    const owner = await repository.account(account.issuer, account.subject, {
      ...(account.name && { name: account.name }),
      ...(account.email && { email: account.email }),
    });
    const previous = cookie(request, sessionCookie);
    if (previous) await repository.removeSession(previous);
    const session = randomToken();
    await repository.saveSession(session, owner, new Date(Date.now() + sessionSeconds * 1000));
    response.cookie(sessionCookie, session, { ...cookieOptions, maxAge: sessionSeconds * 1000 });
    return response.redirect(303, sharedShops && cookie(request, inviteCookie) ? '/invite' : '/');
  });

  app.post('/auth/sign-out', async (request, response) => {
    const session = cookie(request, sessionCookie);
    if (session) await repository.removeSession(session);
    response.clearCookie(sessionCookie, cookieOptions);
    response.clearCookie(inviteCookie, cookieOptions);
    response.redirect(303, '/');
  });

  app.use(async (request, response, next) => {
    const session = cookie(request, sessionCookie);
    const context = session && (await repository.sessionShop(session));
    if (context) {
      response.locals.owner = context.account_id;
      response.locals.sessionToken = session;
      const download = /^\/(?:reports\.csv|payments\/[^/]+\/qr\.png)\/?$/i.test(request.path);
      const shops =
        sharedShops && !download ? await repository.shops(context.account_id) : undefined;
      const activeShopId = context.active_shop_id;
      if (sharedShops && activeShopId) {
        response.locals.shop = shops
          ? shops.find((shop) => shop.id === activeShopId)
          : await repository.shop(context.account_id, activeShopId);
      }
      withViewContext(
        {
          ...currentViewContext(),
          account: { name: context.name, email: context.email },
          shops,
          activeShopId: requestShop(response)?.id,
        },
        next
      );
      return;
    }
    if (sharedShops && request.method === 'GET' && request.path === '/invite') {
      const hasInvite = !!cookie(request, inviteCookie);
      response
        .status(hasInvite ? 200 : 404)
        .send(invitePage(requestLocale(response), { signedIn: false, signedOutLink: hasInvite }));
      return;
    }
    const locale = requestLocale(response);
    if (hasCounterView(response)) return counterRedirect(response, '/');
    if ((request.method === 'GET' || request.method === 'HEAD') && request.path === '/') {
      return response.send(landingPage(locale, origin, sharedShops));
    }
    const copy = messages[locale];
    response
      .status(401)
      .send(
        page(
          locale,
          copy.signIn,
          `<section class="card single"><h1>${copy.signInHeading}</h1><a class="button" href="/auth/google">${copy.googleSignIn}</a></section>`
        )
      );
  });

  app.get('/payment-tags', async (request, response) => {
    const shop = requestShop(response);
    if (sharedShops && (!shop || request.query.shop !== shop.id || !shop.is_active)) {
      return response.sendStatus(404);
    }
    const query = request.query.q;
    if (typeof query !== 'string' || [...query].length > 80) return response.sendStatus(400);
    return response.json(
      await repository.tagSuggestions(paymentScope(response), normalizeTagKey(query))
    );
  });

  app.get('/profile', (_request, response) => {
    response.send(profilePage(requestLocale(response), requestShop(response)));
  });

  async function showPayment(
    response: Response,
    payment: Payment,
    options?: { error?: string; editAmount?: string; editDetails?: PaymentDetailsDraft }
  ) {
    const ids = [payment.created_by, payment.received_by, payment.voided_by].filter(
      (id): id is string => !!id
    );
    const photosEnabled = await photosOn(response);
    const [people, tags, stored] = await Promise.all([
      repository.actors(ids),
      repository.paymentTagLabels(payment),
      photosEnabled
        ? repository.paymentPhoto(paymentScope(response), payment.reference)
        : undefined,
    ]);
    return sendPaymentPage(
      response,
      { ...payment, tags },
      { ...options, people, ...(photosEnabled && { photo: !!stored }) }
    );
  }

  /** Photos need the R2 settings and the shop's own switch; no row or a false row means off. */
  const photosOn = async (response: Response) =>
    !!photos && repository.featureEnabled(paymentScope(response), photoUpload);

  const shopError = (response: Response, error?: unknown) =>
    requestError(
      response,
      409,
      messages[requestLocale(response)][
        error instanceof ShopInactive ? 'shopInactive' : 'shopChanged'
      ]
    );
  const inactive = (response: Response) =>
    sharedShops && requestShop(response)?.is_active === false;

  function paymentScope(response: Response) {
    const account: string = response.locals.owner;
    const shop = requestShop(response);
    return shop ? { account, shopId: shop.id } : account;
  }

  function matchesShop(request: Request, response: Response) {
    const shop = requestShop(response);
    return !sharedShops || (shop !== undefined && formValue(request, 'shop') === shop.id);
  }

  async function writeInShop<T>(
    response: Response,
    write: (repo: PosRepository) => Promise<T>,
    allowInactive = false
  ) {
    const shop = requestShop(response);
    if (!sharedShops) return write(repository);
    if (!shop) throw new ShopChanged();
    return repository.transaction(async (repo) => {
      if (!(await repo.lockActiveShop(response.locals.sessionToken, shop.id))) {
        throw new ShopChanged();
      }
      if (!allowInactive && !(await repo.shopIsActive(shop.id))) throw new ShopInactive();
      return write(repo);
    });
  }

  if (sharedShops) {
    const reportShopChanged = (response: Response) =>
      requestError(response, 409, messages[requestLocale(response)].reportShopChanged, true);

    function shopForReport(request: Request, response: Response, requireBinding = false) {
      const shop = requestShop(response);
      const binding = request.query.shop;
      if (binding === undefined && !requireBinding) {
        if (!shop) response.redirect(303, '/');
        return shop;
      }
      if (!shop || binding !== shop.id) {
        reportShopChanged(response);
        return undefined;
      }
      return shop;
    }

    app.get('/reports', async (request, response) => {
      const shop = shopForReport(request, response);
      if (!shop) return;
      const locale = requestLocale(response);
      const query = parseReportQuery(request.query);
      if (!query) return requestError(response, 400, messages[locale].reportInvalid, true);
      const [report, tags] = await Promise.all([
        repository.report(response.locals.sessionToken, shop.id, query),
        repository.reportTagChoices(response.locals.sessionToken, shop.id),
      ]);
      if (!report) return reportShopChanged(response);
      return response.send(reportPage(locale, shop, query, report, tags));
    });

    app.get('/reports.csv', async (request, response) => {
      const shop = shopForReport(request, response, true);
      if (!shop) return;
      const query = parseReportQuery(request.query);
      const locale = requestLocale(response);
      if (!query) return requestError(response, 400, messages[locale].reportInvalid, true);
      const batches = repository.reportBatches(response.locals.sessionToken, shop.id, query);
      try {
        const first = (await batches.next()).value;
        if (!first) return reportShopChanged(response);
        if (response.destroyed) return;
        response.attachment(`paynow-report-${query.from}-to-${query.to}.csv`);
        response.type('text/csv; charset=utf-8');
        const initialChunk = reportCsvHeader + first.map(reportCsvRow).join('');
        async function* csv() {
          yield initialChunk;
          for await (const batch of batches) {
            if (batch?.length) yield batch.map(reportCsvRow).join('');
          }
        }
        await pipeline(Readable.from(csv(), { objectMode: false }), response);
      } catch (error) {
        if (!response.destroyed) throw error;
        if (
          !(
            error &&
            typeof error === 'object' &&
            'code' in error &&
            ['ERR_STREAM_PREMATURE_CLOSE', 'ECONNRESET'].includes(String(error.code))
          )
        ) {
          console.error('POS report download failed');
        }
      } finally {
        await batches.return();
      }
    });

    app.get('/shop/invite', (_request, response) => response.redirect(303, '/store'));
    app.post('/shop/invite', async (request, response) => {
      if (!matchesShop(request, response)) return shopError(response);
      const shop = requestShop(response)!;
      const token = randomToken();
      const created = await writeInShop(
        response,
        (repo) => repo.createInvitation(response.locals.owner, shop.id, token),
        true
      );
      if (!created) return shopError(response);
      const nonce = randomToken();
      response.set('Content-Security-Policy', `${pagePolicy}; script-src 'nonce-${nonce}'`);
      return response
        .status(201)
        .send(
          inviteCreatedPage(
            requestLocale(response),
            shop,
            `${origin}/invite/open?token=${token}`,
            nonce
          )
        );
    });
    app.get('/store/members/:account/remove', async (request, response) => {
      const shop = requestShop(response);
      const member = shop
        ? (await repository.members(shop.id)).find((row) => row.id === request.params.account)
        : undefined;
      if (!shop || !member) return response.redirect(303, '/store');
      return response.send(
        removeMemberPage(requestLocale(response), shop, member, member.id === response.locals.owner)
      );
    });
    app.post('/store/members/:account/remove', async (request, response) => {
      if (!matchesShop(request, response)) return shopError(response);
      const shop = requestShop(response)!;
      const target = request.params.account;
      if (!uuidPattern.test(target)) return response.redirect(303, '/store');
      const result = await writeInShop(
        response,
        (repo) => repo.removeMember(response.locals.owner, shop.id, target),
        true
      );
      if (result === 'last') {
        return requestError(response, 409, messages[requestLocale(response)].lastShopkeeper);
      }
      return response.redirect(303, target === response.locals.owner ? '/' : '/store');
    });
    app.post('/store/status', async (request, response) => {
      if (!matchesShop(request, response)) return shopError(response);
      const shop = requestShop(response)!;
      const active = formValue(request, 'active') === 'yes';
      await writeInShop(
        response,
        async (repo) => {
          if (!(await repo.setShopActive(response.locals.owner, shop.id, active))) {
            throw new ShopChanged();
          }
        },
        true
      );
      return response.redirect(303, '/store');
    });
    app.get('/store/reset', (_request, response) => {
      const shop = requestShop(response);
      if (!shop) return response.redirect(303, '/store');
      return response.send(resetSalesPage(requestLocale(response), shop));
    });
    app.post('/store/reset', async (request, response) => {
      if (!matchesShop(request, response)) return shopError(response);
      const shop = requestShop(response)!;
      const locale = requestLocale(response);
      if (formValue(request, 'confirm').trim() !== shop.display_name) {
        return response
          .status(422)
          .send(resetSalesPage(locale, shop, messages[locale].resetMismatch));
      }
      const keys = await writeInShop(
        response,
        async (repo) => {
          const photoKeys = photos ? await repo.photoKeys(shop.id) : [];
          await repo.resetSales(shop.id, response.locals.owner);
          return photoKeys;
        },
        true
      );
      // The sales are already gone; a failed delete only leaves unreachable files behind.
      if (photos && keys.length) {
        const failed = await photos.remove(keys).catch(() => keys.length);
        if (failed) console.error(`POS photo cleanup left ${failed} files after a sales reset`);
      }
      return response.redirect(303, '/store');
    });
    app.get('/invite', async (request, response) => {
      const token = cookie(request, inviteCookie);
      const shop = token ? await repository.invitation(response.locals.owner, token) : undefined;
      return response
        .status(shop ? 200 : 404)
        .send(invitePage(requestLocale(response), { signedIn: true, shop }));
    });
    app.post('/invite/accept', async (request, response) => {
      const token = cookie(request, inviteCookie);
      const shop = token
        ? await repository.redeemInvitation(response.locals.owner, token)
        : undefined;
      response.clearCookie(inviteCookie, cookieOptions);
      if (!shop)
        return response.status(404).send(invitePage(requestLocale(response), { signedIn: true }));
      await repository.selectShop(response.locals.sessionToken, shop);
      return response.redirect(303, '/');
    });

    app.get('/shops', (_request, response) =>
      response.send(
        shopsPage(
          requestLocale(response),
          currentViewContext().shops ?? [],
          '/',
          requestShop(response)
        )
      )
    );
    app.post('/shops/select', async (request, response) => {
      const shop = formValue(request, 'shop');
      if (
        !uuidPattern.test(shop) ||
        !(await repository.selectShop(response.locals.sessionToken, shop))
      ) {
        return requestError(response, 404, messages[requestLocale(response)].shopUnavailable);
      }
      const returnTo = languageReturnPath(formValue(request, 'returnTo'));
      return response.redirect(303, returnTo.startsWith('/payments/') ? returnTo : '/');
    });
    app.get('/shops/new', (_request, response) =>
      response.send(storePage(requestLocale(response), undefined, undefined, undefined, true))
    );
  }

  app.get('/', async (_request, response) => {
    const account: string = response.locals.owner;
    let shop = requestShop(response);
    if (sharedShops && !shop) {
      const shops = currentViewContext().shops ?? [];
      if (shops.length === 0) return counterRedirect(response, '/shops/new');
      if (shops.length > 1) {
        return hasCounterView(response)
          ? counterRedirect(response, '/')
          : response.send(shopsPage(requestLocale(response), shops));
      }
      const token: string = response.locals.sessionToken;
      if (await repository.selectShop(token, shops[0]!.id, true)) {
        shop = shops[0];
      } else {
        const current = await repository.sessionShop(token);
        shop = current?.active_shop_id
          ? await repository.shop(account, current.active_shop_id)
          : undefined;
      }
      response.locals.shop = shop;
      if (!shop) return counterRedirect(response, '/shops');
    }
    const store = sharedShops ? shop : await repository.store(account);
    if (!store) return counterRedirect(response, '/store');
    return sendCounterReply(
      response,
      checkoutPage(
        requestLocale(response),
        store,
        randomUUID(),
        await repository.recent(paymentScope(response)),
        checkoutNonce(response),
        { shop, fragment: hasCounterView(response) }
      )
    );
  });

  app.get('/store', async (_request, response) => {
    const shop = requestShop(response);
    if (sharedShops && !shop) return response.redirect(303, '/');
    const store = shop ?? (await repository.store(response.locals.owner));
    return response.send(
      storePage(
        requestLocale(response),
        store,
        undefined,
        shop,
        false,
        sharedShops && shop
          ? {
              members: await repository.members(shop.id),
              you: response.locals.owner,
              reset: await repository.lastReset(shop.id),
            }
          : undefined,
        await tagManagement(response)
      )
    );
  });

  async function tagManagement(
    response: Response,
    extra: Pick<TagManagement, 'error' | 'draft'> = {}
  ): Promise<TagManagement> {
    return {
      tags: await repository.shopTags(paymentScope(response)),
      editable: !inactive(response),
      ...extra,
    };
  }

  const tagAction =
    (
      change: (
        repo: PosRepository,
        request: Request,
        scope: ReturnType<typeof paymentScope>,
        copy: (typeof messages)[Locale]
      ) => Promise<string | undefined>,
      draftId: (request: Request) => string
    ) =>
    async (request: Request, response: Response) => {
      if (!matchesShop(request, response)) return shopError(response);
      const locale = requestLocale(response);
      const store = requestShop(response) ?? (await repository.store(response.locals.owner));
      if (!store) return response.redirect(303, '/store');
      const error = await writeInShop(response, (repo) =>
        change(repo, request, paymentScope(response), messages[locale])
      );
      if (!error) return response.redirect(303, '/store');
      return response.status(422).send(
        storePage(
          locale,
          store,
          undefined,
          requestShop(response),
          false,
          undefined,
          await tagManagement(response, {
            error,
            draft: { id: draftId(request), value: formValue(request, 'name') },
          })
        )
      );
    };
  const tagId = (request: Request) => {
    const id = String(request.params.id ?? '');
    return uuidPattern.test(id) ? id : '';
  };

  app.post(
    '/store/tags',
    tagAction(
      async (repo, request, scope, copy) => {
        const tag = parseTagName(formValue(request, 'name'));
        if (!tag) return copy.tagNameInvalid;
        if (!(await repo.addTag(scope, tag))) return copy.tagExists;
      },
      () => ''
    )
  );
  app.post(
    '/store/tags/:id',
    tagAction(async (repo, request, scope, copy) => {
      const tag = parseTagName(formValue(request, 'name'));
      if (!tag) return copy.tagNameInvalid;
      const id = tagId(request);
      if (id && (await repo.renameTag(scope, id, tag)) === 'taken') return copy.tagExists;
    }, tagId)
  );
  app.get('/store/tags/:id/delete', async (request, response) => {
    const tag = (await repository.shopTags(paymentScope(response))).find(
      (row) => row.id === tagId(request)
    );
    if (!tag || inactive(response)) return response.redirect(303, '/store');
    return response.send(deleteTagPage(requestLocale(response), requestShop(response), tag));
  });
  app.post('/store/tags/:id/delete', async (request, response) => {
    if (!matchesShop(request, response)) return shopError(response);
    const id = tagId(request);
    if (id) await writeInShop(response, (repo) => repo.deleteTag(paymentScope(response), id));
    return response.redirect(303, '/store');
  });

  function saveStore(create = false) {
    return async (request: Request, response: Response) => {
      if (!create && !matchesShop(request, response)) return shopError(response);
      const locale = requestLocale(response);
      const name = formValue(request, 'name').trim();
      const input = formValue(request, 'proxy');
      const proxy = input.length <= 40 ? detectProxyType(input) : null;
      const recipient = formValue(request, 'recipient').trim();
      const store = {
        display_name: name,
        proxy_type: proxy?.type ?? 'mobile',
        proxy_value: input,
        recipient_name: recipient,
      } as const;
      const shop = requestShop(response);
      const recipientInvalid = !recipient || [...recipient].length > 80 || recipient.includes('\0');
      if (
        !name ||
        name.length > 80 ||
        name.includes('\0') ||
        !proxy ||
        formValue(request, 'registered') !== 'yes' ||
        recipientInvalid
      ) {
        const copy = messages[locale];
        return response
          .status(422)
          .send(
            storePage(
              locale,
              store,
              recipientInvalid && name && proxy ? copy.invalidRecipient : copy.invalidStore,
              create ? undefined : shop,
              create
            )
          );
      }
      const saved = { ...store, proxy_value: proxy.normalized };
      const account: string = response.locals.owner;
      if (create) {
        await repository.transaction(async (repo) => {
          const created = await repo.createShop(account, saved);
          if (!(await repo.selectShop(response.locals.sessionToken, created.id)))
            throw new ShopChanged();
        });
      } else if (shop) {
        await writeInShop(
          response,
          async (repo) => {
            if (!(await repo.saveShop(account, shop.id, saved))) throw new ShopChanged();
          },
          true
        );
      } else {
        await repository.saveStore(account, saved);
      }
      return response.redirect(303, '/');
    };
  }

  app.post('/store', saveStore());
  if (sharedShops) app.post('/shops/new', saveStore(true));

  const issuePayment =
    (paymentMethod: PaymentMethod) => async (request: Request, response: Response) => {
      const locale = requestLocale(response);
      const copy = messages[locale];
      const shop = requestShop(response);
      if (paymentMethod === 'cash' && sharedShops && !shop && !formValue(request, 'shop')) {
        return counterRedirect(response, '/');
      }
      if (!matchesShop(request, response)) return shopError(response);
      if (inactive(response)) return shopError(response, new ShopInactive());
      const store = shop ?? (await repository.store(response.locals.owner));
      if (!store) return counterRedirect(response, '/store');
      const input = formValue(request, 'amount');
      const amount = parseAmount(input);
      const descriptionInput = formValue(request, 'description');
      const description = descriptionInput.trim() || null;
      const tagsInput = formValue(request, 'tags');
      const tags = parsePaymentTags(request.body?.tags);
      const submission = formValue(request, 'submission');
      const redisplay = (status: number, error: string, formSubmission = submission) => {
        const html = checkoutPage(
          locale,
          store,
          formSubmission,
          undefined,
          checkoutNonce(response),
          {
            amount: input,
            description: descriptionInput,
            tags: tagsInput,
            error,
            paymentMethod,
            shop,
            fragment: hasCounterView(response),
          }
        );
        return sendCounterReply(response.status(status), html);
      };
      if (!amount || !uuidPattern.test(submission)) {
        return redisplay(
          422,
          copy.invalidAmount,
          uuidPattern.test(submission) ? submission : randomUUID()
        );
      }
      if (description && ([...description].length > 120 || description.includes('\0'))) {
        return redisplay(422, copy.invalidDescription);
      }
      if (!tags) return redisplay(422, copy.invalidTags);
      let payment: Awaited<ReturnType<PosRepository['issue']>>;
      try {
        payment = await writeInShop(response, (repo) =>
          repo.issue(paymentScope(response), submission, amount, description, paymentMethod, tags)
        );
      } catch (error) {
        if (error instanceof ShopChanged) return shopError(response, error);
        return redisplay(503, copy.saleSaveFailed);
      }
      if (!payment) return counterRedirect(response, '/store');
      if (
        payment.payment_method !== paymentMethod ||
        (payment.original_amount_cents ?? payment.amount_cents) !== amount ||
        (payment.submitted_details
          ? payment.submitted_details.description
          : payment.description) !== description ||
        JSON.stringify(payment.submitted_details?.tags ?? []) !==
          JSON.stringify(tags.map((tag) => tag.key))
      ) {
        return redisplay(409, copy.saleConflict);
      }
      return hasCounterView(response)
        ? showPayment(response, payment)
        : counterRedirect(response, `/payments/${payment.reference}`);
    };

  const issuePayNow = issuePayment('paynow');
  const issueCash = issuePayment('cash');
  app.post('/payments', issuePayNow);
  app.post('/payments/cash', issueCash);
  app.post('/payments/checkout', (request, response) => {
    const method = formValue(request, 'payment_method');
    if (method === 'paynow') return issuePayNow(request, response);
    if (method === 'cash') return issueCash(request, response);
    return requestError(response, 422, messages[requestLocale(response)].invalidPaymentMethod);
  });

  async function paymentFor(request: Request, response: Response) {
    const reference = request.params.reference;
    if (typeof reference !== 'string' || !referencePattern.test(reference)) return undefined;
    if (sharedShops && !requestShop(response)) return undefined;
    return repository.payment(paymentScope(response), reference);
  }

  const notFound = (response: Response) => {
    const locale = requestLocale(response);
    const copy = messages[locale];
    if (hasCounterView(response)) {
      return sendCounterReply(response.status(404), {
        kind: 'blocked',
        message: copy.paymentUnavailable,
      });
    }
    return response
      .status(404)
      .send(
        page(
          locale,
          copy.paymentUnavailable,
          `<h1>${copy.paymentUnavailable}</h1><a href="/">${copy.backToCheckout}</a>`,
          true
        )
      );
  };

  const conflict = (response: Response, payment: Payment | undefined) => {
    if (!payment) return notFound(response);
    return showPayment(response.status(409), payment, {
      error: messages[requestLocale(response)].paymentConflict,
    });
  };

  const updateUnavailable = (response: Response, reference: string) => {
    const locale = requestLocale(response);
    const copy = messages[locale];
    const path = `/payments/${reference}`;
    if (hasCounterView(response)) {
      return sendCounterReply(response.status(503), {
        kind: 'blocked',
        message: copy.updateUnconfirmed,
      });
    }
    return response.status(503).send(
      page(
        locale,
        copy.updateUnavailable,
        `<section class="card single"><h1>${copy.checkPaymentAgain}</h1>
<p>${copy.updateUnconfirmed}</p>
<a class="button" href="${path}">${copy.reopenPayment}</a></section>`,
        true,
        path
      )
    );
  };

  app.get('/payments/:reference', async (request, response) => {
    const payment = await paymentFor(request, response);
    if (!payment) {
      const reference = request.params.reference;
      if (sharedShops && typeof reference === 'string' && referencePattern.test(reference)) {
        const shop = await repository.paymentShop(response.locals.owner, reference);
        if (shop) {
          if (hasCounterView(response)) return counterRedirect(response, `/payments/${reference}`);
          return response.send(
            shopsPage(
              requestLocale(response),
              [shop],
              `/payments/${reference}`,
              requestShop(response)
            )
          );
        }
      }
      return notFound(response);
    }
    return showPayment(response, payment);
  });

  app.get('/payments/:reference/qr.png', async (request, response) => {
    const payment = await paymentFor(request, response);
    if (payment?.payment_method !== 'paynow' || payment.status !== 'pending') {
      return notFound(response);
    }
    const revision = request.query.revision;
    if (revision !== undefined && revision !== String(payment.revision)) return notFound(response);
    return response.type('png').send(await paymentQrPng(payment.payload));
  });

  if (photos) {
    const storage = photos;
    app.get('/payments/:reference/photo', async (request, response) => {
      if (!(await photosOn(response))) return notFound(response);
      const payment = await paymentFor(request, response);
      const stored =
        payment && (await repository.paymentPhoto(paymentScope(response), payment.reference));
      if (!stored) return notFound(response);
      let object: globalThis.Response | undefined;
      try {
        object = await storage.get(stored.object_key);
      } catch {
        console.error('POS photo storage read failed');
        return response.status(503).type('text').send('Photo unavailable');
      }
      if (!object?.body) return notFound(response);
      response.type(stored.content_type).set('Content-Disposition', 'inline');
      return pipeline(Readable.fromWeb(object.body as never), response);
    });

    app.post('/payments/:reference/photo', async (request, response) => {
      if (!(await photosOn(response))) return notFound(response);
      const form = await readPhotoForm(request);
      if (!form) return requestError(response, 400, messages[requestLocale(response)].invalidPhoto);
      request.body = form.fields;
      if (!matchesShop(request, response)) return shopError(response);
      if (inactive(response)) return shopError(response, new ShopInactive());
      const payment = await paymentFor(request, response);
      if (!payment) return notFound(response);
      if (payment.status === 'voided') return conflict(response, payment);
      const copy = messages[requestLocale(response)];
      const type = form.photo && imageType(form.photo);
      if (!form.photo || !type) {
        return showPayment(response.status(422), payment, { error: copy.invalidPhoto });
      }
      const key = `shops/${payment.shop_id}/${randomUUID()}`;
      try {
        await storage.put(key, form.photo, type);
      } catch {
        console.error('POS photo storage write failed');
        return showPayment(response.status(503), payment, { error: copy.photoUnavailable });
      }
      let saved: { previous: string | null } | undefined;
      try {
        saved = await writeInShop(response, (repo) =>
          repo.setPhoto(paymentScope(response), payment.reference, {
            key,
            type,
            size: form.photo!.length,
          })
        );
      } catch (error) {
        await storage.remove([key]);
        if (error instanceof ShopChanged) return shopError(response, error);
        return showPayment(response.status(503), payment, { error: copy.photoUnavailable });
      }
      if (!saved) {
        await storage.remove([key]);
        return conflict(response, await paymentFor(request, response));
      }
      if (saved.previous) await storage.remove([saved.previous]);
      return response.redirect(303, `/payments/${payment.reference}`);
    });

    app.post('/payments/:reference/photo/remove', async (request, response) => {
      if (!(await photosOn(response))) return notFound(response);
      if (!matchesShop(request, response)) return shopError(response);
      if (inactive(response)) return shopError(response, new ShopInactive());
      const payment = await paymentFor(request, response);
      if (!payment) return notFound(response);
      if (payment.status === 'voided') return conflict(response, payment);
      try {
        const key = await writeInShop(response, (repo) =>
          repo.removePhoto(paymentScope(response), payment.reference)
        );
        if (key) await storage.remove([key]);
      } catch (error) {
        if (error instanceof ShopChanged) return shopError(response, error);
        return showPayment(response.status(503), payment, {
          error: messages[requestLocale(response)].photoUnavailable,
        });
      }
      return response.redirect(303, `/payments/${payment.reference}`);
    });
  }

  app.post('/payments/:reference/details', async (request, response) => {
    if (!matchesShop(request, response)) return shopError(response);
    if (inactive(response)) return shopError(response, new ShopInactive());
    const payment = await paymentFor(request, response);
    if (!payment) return notFound(response);
    if (
      payment.status === 'voided' ||
      formValue(request, 'revision') !== String(payment.revision)
    ) {
      return conflict(response, payment);
    }
    const editDetails = {
      description: formValue(request, 'description'),
      tags: formValue(request, 'tags'),
    };
    const description = editDetails.description.trim() || null;
    const tags = parsePaymentTags(request.body?.tags);
    const copy = messages[requestLocale(response)];
    // The amount belongs to the same form for a pending PayNow payment.
    const amountInput = typeof request.body?.amount === 'string' ? request.body.amount : undefined;
    if (
      amountInput !== undefined &&
      (payment.payment_method !== 'paynow' || payment.status !== 'pending')
    ) {
      return conflict(response, payment);
    }
    const amount = amountInput === undefined ? undefined : parseAmount(amountInput);
    if (amountInput !== undefined && !amount) {
      return showPayment(response.status(422), payment, {
        error: copy.invalidAmount,
        editAmount: amountInput,
        editDetails,
      });
    }
    if (description && ([...description].length > 120 || description.includes('\0'))) {
      return showPayment(response.status(422), payment, {
        error: copy.invalidDescription,
        ...(amountInput !== undefined && { editAmount: amountInput }),
        editDetails,
      });
    }
    if (!tags) {
      return showPayment(response.status(422), payment, {
        error: copy.invalidTags,
        ...(amountInput !== undefined && { editAmount: amountInput }),
        editDetails,
      });
    }
    try {
      // Amount and details change together or not at all.
      await writeInShop(response, async (repo) => {
        let current = payment;
        if (amount && amount !== payment.amount_cents) {
          const edited = await repo.editAmount(paymentScope(response), payment, amount);
          if (!edited) throw new EditConflict();
          current = edited;
        }
        if (!(await repo.editDetails(paymentScope(response), current, description, tags))) {
          throw new EditConflict();
        }
      });
      return response.redirect(303, `/payments/${payment.reference}`);
    } catch (error) {
      if (error instanceof EditConflict) {
        return conflict(response, await paymentFor(request, response));
      }
      if (error instanceof ShopChanged) return shopError(response, error);
      return showPayment(response.status(503), payment, {
        error: copy.updateUnconfirmed,
        ...(amountInput !== undefined && { editAmount: amountInput }),
        editDetails,
      });
    }
  });

  app.post('/payments/:reference/amount', async (request, response) => {
    if (!matchesShop(request, response)) return shopError(response);
    if (inactive(response)) return shopError(response, new ShopInactive());
    const payment = await paymentFor(request, response);
    if (!payment) return notFound(response);
    if (
      payment.status !== 'pending' ||
      formValue(request, 'revision') !== String(payment.revision)
    ) {
      return conflict(response, payment);
    }
    const input = formValue(request, 'amount');
    const amount = parseAmount(input);
    if (!amount) {
      return showPayment(response.status(422), payment, {
        error: messages[requestLocale(response)].invalidAmount,
        editAmount: input,
      });
    }
    const path = `/payments/${payment.reference}`;
    if (amount === payment.amount_cents) return response.redirect(303, path);
    try {
      const updated = await writeInShop(response, (repo) =>
        repo.editAmount(paymentScope(response), payment, amount)
      );
      if (updated) return response.redirect(303, path);
      return conflict(response, await paymentFor(request, response));
    } catch (error) {
      if (error instanceof ShopChanged) return shopError(response, error);
      return updateUnavailable(response, payment.reference);
    }
  });

  app.get('/payments/:reference/void', async (request, response) => {
    const payment = await paymentFor(request, response);
    if (!payment) return notFound(response);
    if (payment.status !== 'pending') return conflict(response, payment);
    return response.send(voidPaymentPage(requestLocale(response), payment, requestShop(response)));
  });

  function finalizePayment(status: 'received' | 'voided', method: 'receive' | 'voidPayment') {
    return async (request: Request, response: Response) => {
      if (!matchesShop(request, response)) return shopError(response);
      if (inactive(response)) return shopError(response, new ShopInactive());
      const payment = await paymentFor(request, response);
      if (!payment) return notFound(response);
      if (payment.payment_method === 'cash') return conflict(response, payment);
      const path = `/payments/${payment.reference}`;
      const finalized = (stored: Payment) =>
        hasCounterView(response) ? showPayment(response, stored) : response.redirect(303, path);
      if (payment.status === status) return finalized(payment);
      if (
        payment.status !== 'pending' ||
        formValue(request, 'revision') !== String(payment.revision)
      ) {
        return conflict(response, payment);
      }
      try {
        const updated = await writeInShop(response, (repo) =>
          repo[method](paymentScope(response), payment.reference, payment.revision)
        );
        if (updated) return finalized(updated);
        const current = await paymentFor(request, response);
        if (current?.status === status) return finalized(current);
        return conflict(response, current);
      } catch (error) {
        if (error instanceof ShopChanged) return shopError(response, error);
        return updateUnavailable(response, payment.reference);
      }
    };
  }

  app.post('/payments/:reference/receive', finalizePayment('received', 'receive'));
  app.post('/payments/:reference/void', finalizePayment('voided', 'voidPayment'));

  app.use((error: unknown, _request: Request, response: Response, _next: express.NextFunction) => {
    if (error instanceof ShopChanged) {
      shopError(response, error);
      return;
    }
    const copy = messages[requestLocale(response)];
    const status =
      error && typeof error === 'object' && 'status' in error ? error.status : undefined;
    if (status === 400 || status === 413) {
      requestError(response, status, copy.invalidForm);
      return;
    }
    console.error('POS request failed');
    requestError(response, 503, copy.requestFailed);
  });
  return app;
}
