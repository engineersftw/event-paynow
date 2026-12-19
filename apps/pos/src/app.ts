import { randomBytes, randomUUID } from 'node:crypto';
import { bmpToPng, detectProxyType, parseAmount, renderQrPng } from '@event-paynow/paynow-qr';
import express, { type Request, type Response } from 'express';
import type { IdentityProvider } from './identity';
import type { Payment, PosRepository } from './repository';
import { checkoutPage, page, paymentPage, storePage, stylesheet, voidPaymentPage } from './view';

const sessionCookie = 'pos_session';
const attemptCookie = 'pos_login';
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const referencePattern = /^[A-Z2-7]{10}$/;
const sessionSeconds = 8 * 60 * 60;
const pagePolicy =
  "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const paymentImagePolicy = pagePolicy.replace("img-src 'self'", "img-src 'self' data:");
const amountError =
  'Enter an amount from SGD 0.01 to SGD 100,000.00 with up to two decimal places.';
const randomToken = () => randomBytes(32).toString('base64url');

function cookie(request: Request, name: string) {
  const prefix = `${name}=`;
  const token = request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
  return token && /^[\w-]{43}$/.test(token) ? token : undefined;
}

function formValue(request: Request, field: string): string {
  const value: unknown = request.body?.[field];
  return typeof value === 'string' ? value : '';
}

async function paymentQrPng(payload: string) {
  return Buffer.from(await bmpToPng(await renderQrPng(payload)));
}

async function sendPaymentPage(
  response: Response,
  payment: Payment,
  options?: { error?: string; editAmount?: string }
) {
  let qrImage: string | undefined;
  if (payment.status === 'pending') {
    try {
      const png = await paymentQrPng(payment.payload);
      qrImage = `data:image/png;base64,${png.toString('base64')}`;
      response.set('Content-Security-Policy', paymentImagePolicy);
    } catch {
      // Keep edit and void available if rendering the QR fails.
      console.error('POS QR rendering failed');
    }
  }
  return response.send(paymentPage(payment, { ...options, qrImage }));
}

export function createApp(origin: string, repository: PosRepository, identity: IdentityProvider) {
  const app = express();
  const cookieOptions = {
    httpOnly: true,
    secure: origin.startsWith('https:'),
    sameSite: 'lax' as const,
    path: '/',
  };

  app.disable('x-powered-by');
  app.use((_request, response, next) => {
    response.set({
      'Cache-Control': 'no-store',
      'Content-Security-Policy': pagePolicy,
      'Referrer-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
    });
    next();
  });
  app.use((request, response, next) => {
    if (request.method === 'POST' && request.get('origin') !== origin) {
      response.status(403).send('This request must come from PayNow POS.');
      return;
    }
    next();
  });
  app.use(express.urlencoded({ extended: false, limit: '8kb' }));
  app.get('/healthz', (_request, response) => {
    response.send('OK');
  });
  app.get('/style.css', (_request, response) => {
    response.type('css').send(stylesheet);
  });

  app.get('/auth/google', async (_request, response) => {
    const token = randomToken();
    const attempt = { state: randomToken(), nonce: randomToken(), verifier: randomToken() };
    const destination = await identity.authorize(attempt);
    await repository.saveAttempt(token, attempt);
    response.cookie(attemptCookie, token, { ...cookieOptions, maxAge: 600_000 });
    response.redirect(303, destination.href);
  });

  app.get('/auth/callback', async (request, response) => {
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
            'Sign-in failed',
            '<section class="card single"><h1>Sign-in failed</h1><a href="/">Return to sign in</a></section>'
          )
        );
    if (!attempt) return invalid();
    let account: Awaited<ReturnType<IdentityProvider['identify']>>;
    try {
      account = await identity.identify(callback, attempt);
    } catch {
      return invalid();
    }
    const owner = await repository.account(account.issuer, account.subject);
    const previous = cookie(request, sessionCookie);
    if (previous) await repository.removeSession(previous);
    const session = randomToken();
    await repository.saveSession(session, owner, new Date(Date.now() + sessionSeconds * 1000));
    response.cookie(sessionCookie, session, { ...cookieOptions, maxAge: sessionSeconds * 1000 });
    return response.redirect(303, '/');
  });

  app.post('/auth/sign-out', async (request, response) => {
    const session = cookie(request, sessionCookie);
    if (session) await repository.removeSession(session);
    response.clearCookie(sessionCookie, cookieOptions);
    response.redirect(303, '/');
  });

  app.use(async (request, response, next) => {
    const session = cookie(request, sessionCookie);
    const owner = session ? await repository.session(session) : undefined;
    if (owner) {
      response.locals.owner = owner;
      next();
      return;
    }
    response
      .status(request.path === '/' ? 200 : 401)
      .send(
        page(
          'Sign in',
          '<section class="card single"><h1>Sign in to PayNow POS</h1><a class="button" href="/auth/google">Continue with Google</a></section>'
        )
      );
  });

  app.get('/', async (_request, response) => {
    const store = await repository.store(response.locals.owner);
    if (!store) return response.redirect(303, '/store');
    return response.send(
      checkoutPage(store, randomUUID(), await repository.recent(response.locals.owner))
    );
  });

  app.get('/store', async (_request, response) => {
    response.send(storePage(await repository.store(response.locals.owner)));
  });

  app.post('/store', async (request, response) => {
    const name = formValue(request, 'name').trim();
    const input = formValue(request, 'proxy');
    const proxy = input.length <= 40 ? detectProxyType(input) : null;
    const store = { display_name: name, proxy_type: proxy?.type ?? 'mobile', proxy_value: input };
    if (!name || name.length > 80 || !proxy || formValue(request, 'registered') !== 'yes') {
      return response
        .status(422)
        .send(
          storePage(
            store,
            'Enter a store name and a valid PayNow UEN or mobile number, then confirm its registration.'
          )
        );
    }
    await repository.saveStore(response.locals.owner, { ...store, proxy_value: proxy.normalized });
    return response.redirect(303, '/');
  });

  app.post('/payments', async (request, response) => {
    const owner = response.locals.owner;
    const store = await repository.store(owner);
    if (!store) return response.redirect(303, '/store');
    const input = formValue(request, 'amount');
    const amount = parseAmount(input);
    const descriptionInput = formValue(request, 'description');
    const description = descriptionInput.trim() || null;
    const submission = formValue(request, 'submission');
    const redisplay = (status: number, error: string, formSubmission = submission) => {
      const html = checkoutPage(store, formSubmission, undefined, {
        amount: input,
        description: descriptionInput,
        error,
      });
      return response.status(status).send(html);
    };
    if (!amount || !uuidPattern.test(submission)) {
      return redisplay(422, amountError, uuidPattern.test(submission) ? submission : randomUUID());
    }
    if (description && ([...description].length > 120 || description.includes('\0'))) {
      return redisplay(422, 'Enter a plain-text description of up to 120 characters.');
    }
    let payment: Awaited<ReturnType<PosRepository['issue']>>;
    try {
      payment = await repository.issue(owner, submission, amount, description);
    } catch {
      return redisplay(
        503,
        'We could not confirm the sale was saved. Select Generate QR to retry.'
      );
    }
    if (!payment) return response.redirect(303, '/store');
    if (
      (payment.original_amount_cents ?? payment.amount_cents) !== amount ||
      payment.description !== description
    ) {
      return redisplay(
        409,
        'This checkout already created a sale with different details. Open it from Recent payments or start a new sale.'
      );
    }
    return response.redirect(303, `/payments/${payment.reference}`);
  });

  async function paymentFor(request: Request, response: Response) {
    const reference = request.params.reference;
    if (typeof reference !== 'string' || !referencePattern.test(reference)) return undefined;
    return repository.payment(response.locals.owner, reference);
  }

  const notFound = (response: Response) =>
    response
      .status(404)
      .send(
        page(
          'Payment unavailable',
          '<h1>Payment unavailable</h1><a href="/">Back to checkout</a>',
          true
        )
      );

  const conflict = (response: Response, payment: Payment | undefined) => {
    if (!payment) return notFound(response);
    return sendPaymentPage(response.status(409), payment, {
      error: 'This payment has changed. Check the current details before trying again.',
    });
  };

  const updateUnavailable = (response: Response, reference: string) =>
    response.status(503).send(
      page(
        'Payment update unavailable',
        `<section class="card single"><h1>Check the payment again</h1>
<p>We could not confirm that your update was saved.</p>
<a class="button" href="/payments/${reference}">Reopen payment</a></section>`,
        true
      )
    );

  app.get('/payments/:reference', async (request, response) => {
    const payment = await paymentFor(request, response);
    if (!payment) return notFound(response);
    return sendPaymentPage(response, payment);
  });

  app.get('/payments/:reference/qr.png', async (request, response) => {
    const payment = await paymentFor(request, response);
    if (payment?.status !== 'pending') return notFound(response);
    const revision = request.query.revision;
    if (revision !== undefined && revision !== String(payment.revision)) return notFound(response);
    return response.type('png').send(await paymentQrPng(payment.payload));
  });

  app.post('/payments/:reference/amount', async (request, response) => {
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
      return sendPaymentPage(response.status(422), payment, {
        error: amountError,
        editAmount: input,
      });
    }
    const path = `/payments/${payment.reference}`;
    if (amount === payment.amount_cents) return response.redirect(303, path);
    try {
      const updated = await repository.editAmount(payment, amount);
      if (updated) return response.redirect(303, path);
      return conflict(response, await paymentFor(request, response));
    } catch {
      return updateUnavailable(response, payment.reference);
    }
  });

  app.get('/payments/:reference/void', async (request, response) => {
    const payment = await paymentFor(request, response);
    if (!payment) return notFound(response);
    if (payment.status !== 'pending') return conflict(response, payment);
    return response.send(voidPaymentPage(payment));
  });

  function finalizePayment(status: 'received' | 'voided', method: 'receive' | 'voidPayment') {
    return async (request: Request, response: Response) => {
      const payment = await paymentFor(request, response);
      if (!payment) return notFound(response);
      const path = `/payments/${payment.reference}`;
      if (payment.status === status) return response.redirect(303, path);
      if (
        payment.status !== 'pending' ||
        formValue(request, 'revision') !== String(payment.revision)
      ) {
        return conflict(response, payment);
      }
      try {
        const updated = await repository[method](
          payment.owner_id,
          payment.reference,
          payment.revision
        );
        if (updated) return response.redirect(303, path);
        const current = await paymentFor(request, response);
        if (current?.status === status) return response.redirect(303, path);
        return conflict(response, current);
      } catch {
        return updateUnavailable(response, payment.reference);
      }
    };
  }

  app.post('/payments/:reference/receive', finalizePayment('received', 'receive'));
  app.post('/payments/:reference/void', finalizePayment('voided', 'voidPayment'));

  app.use((error: unknown, _request: Request, response: Response, _next: express.NextFunction) => {
    const status =
      error && typeof error === 'object' && 'status' in error ? error.status : undefined;
    if (status === 400 || status === 413) {
      response.status(status).send('Invalid form submission.');
      return;
    }
    console.error('POS request failed');
    response
      .status(503)
      .send(
        page(
          'Try again',
          '<section class="card single"><h1>Try again</h1><p>The request could not be completed.</p><a href="/">Return to checkout</a></section>'
        )
      );
  });
  return app;
}
