import { randomUUID } from 'node:crypto';
import { chromium, type Request } from 'playwright';
import { expect, type TestContext, test } from 'vitest';
import { type CounterReply, counterViewHeader, counterViewVersion } from '../src/counter-view';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

async function counterFixture(t: TestContext) {
  const pool = await testDatabase(t);
  const repo = new PosRepository(pool);
  const app = await httpApp(t, repo, undefined, true);
  const session = await app.signIn('counter-owner');
  const account = await repo.account('https://identity.example', 'counter-owner');
  expect(
    (
      await app.post(
        '/shops/new',
        {
          name: 'Test counter',
          proxy: '91234567',
          recipient: 'Test recipient',
          registered: 'yes',
        },
        session
      )
    ).status
  ).toBe(303);
  const [shop] = await repo.shops(account);
  return { ...app, session, shop: shop!, pool };
}

test.skipIf(!testDatabaseUrl)(
  'counter responses share the normal authorization and sale rules',
  async (t) => {
    const app = await counterFixture(t);
    const request = (
      path: string,
      form?: Record<string, string>,
      cookie = app.session,
      origin = app.origin
    ) =>
      fetch(app.origin + path, {
        method: form ? 'POST' : 'GET',
        redirect: 'manual',
        headers: { [counterViewHeader]: counterViewVersion, cookie, origin },
        ...(form && { body: new URLSearchParams(form) }),
      });
    async function reply(response: Response, status: number) {
      expect(response.status).toBe(status);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('vary')).toContain(counterViewHeader);
      expect(response.headers.get(counterViewHeader)).toBe(counterViewVersion);
      expect(response.headers.get('location')).toBeNull();
      return (await response.json()) as CounterReply;
    }
    const checkout = await reply(await request('/'), 200);
    expect(checkout).toMatchObject({ kind: 'view', path: '/', title: 'Checkout · PayNow POS' });
    const native = await app.get('/', app.session);
    expect(await native.text()).toMatch(/^<!doctype html>/);
    expect(native.headers.get('vary')).toContain(counterViewHeader);

    const sale = {
      shop: app.shop.id,
      amount: '12.50',
      submission: randomUUID(),
      description: 'Two items',
      payment_method: 'paynow',
    };
    const invalid = await reply(
      await request('/payments/checkout', { ...sale, amount: 'invalid' }),
      422
    );
    expect(invalid).toMatchObject({
      kind: 'view',
      path: '/',
      html: expect.stringContaining('value="invalid"'),
    });
    expect(
      await reply(await request('/payments/checkout', { ...sale, shop: randomUUID() }), 409)
    ).toMatchObject({ kind: 'blocked' });
    expect(
      await reply(
        await request('/payments/checkout', sale, app.session, 'https://wrong.example'),
        403
      )
    ).toMatchObject({ kind: 'blocked' });
    expect(await reply(await request('/payments/checkout', sale, ''), 200)).toEqual({
      kind: 'navigate',
      path: '/',
    });

    const payment = await reply(await request('/payments/checkout', sale), 200);
    if (payment.kind !== 'view') throw new Error('Expected committed payment view');
    expect(payment.path).toMatch(/^\/payments\/[A-Z2-7]{10}$/);
    expect(payment.html).toContain('data:image/png;base64,');
    expect(payment.html).toContain('Test recipient');
    expect(payment.html).not.toContain('<script');
    expect(await reply(await request('/payments/checkout', sale), 200)).toEqual(payment);
    expect(await reply(await request(payment.path), 200)).toEqual(payment);
    const outsider = await app.signIn('outsider');
    expect(await reply(await request(payment.path, undefined, outsider), 404)).toMatchObject({
      kind: 'blocked',
    });
    const receipt = { shop: app.shop.id, revision: '0' };
    const conflict = await reply(
      await request(`${payment.path}/receive`, { ...receipt, revision: '99' }),
      409
    );
    expect(conflict).toMatchObject({
      kind: 'view',
      path: payment.path,
      html: expect.stringContaining('role="alert"'),
    });
    const received = await reply(await request(`${payment.path}/receive`, receipt), 200);
    expect(received).toMatchObject({
      kind: 'view',
      path: payment.path,
      html: expect.stringContaining('badge received'),
    });
    expect(await reply(await request(`${payment.path}/receive`, receipt), 200)).toEqual(received);

    const cash = await reply(
      await request('/payments/checkout', {
        ...sale,
        submission: randomUUID(),
        payment_method: 'cash',
      }),
      200
    );
    expect(cash).toMatchObject({ kind: 'view', html: expect.stringContaining('badge received') });
    expect(cash.kind === 'view' && cash.html.includes('payment-qr')).toBe(false);
    const normalWrite = await app.post(
      '/payments/checkout',
      { ...sale, submission: randomUUID() },
      app.session
    );
    expect(normalWrite.status).toBe(303);
    expect(normalWrite.headers.get('location')).toMatch(/^\/payments\//);
    expect((await app.pool.query('SELECT reference FROM payments')).rowCount).toBe(3);
  }
);

async function openCounter(
  t: TestContext,
  app: Awaited<ReturnType<typeof counterFixture>>,
  javaScriptEnabled = true
) {
  const browser = await chromium.launch();
  t.onTestFinished(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1024, height: 600 }, javaScriptEnabled });
  page.setDefaultTimeout(5000);
  await page
    .context()
    .addCookies([{ name: 'pos_session', value: app.session.split('=')[1]!, url: app.origin }]);
  await page.goto(app.origin);
  return { browser, page };
}

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test.skipIf(!testDatabaseUrl)(
  'the enhanced sale flow uses one document, supports history and reloads',
  async (t) => {
    const app = await counterFixture(t);
    const { browser, page } = await openCounter(t, app);
    await page.context().addCookies([{ name: 'pos_locale', value: 'zh-Hans-SG', url: app.origin }]);
    await page.reload();
    const header = await page.locator('header').elementHandle();
    const expectSameHeader = async () =>
      expect(
        await page.evaluate((original) => original === document.querySelector('header'), header)
      ).toBe(true);
    await page.locator('.checkout-header-toggle').click();
    const requests: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/payments')) {
        requests.push(`${request.method()} ${new URL(request.url()).pathname}`);
      }
    });

    const saveStarted = gate();
    const allowSave = gate();
    await page.route(
      '**/payments/checkout',
      async (route) => {
        saveStarted.resolve();
        await allowSave.promise;
        await route.continue();
      },
      { times: 1 }
    );
    await page.locator('#amount').fill('8.25');
    await page.locator('.checkout .primary').click();
    await saveStarted.promise;
    try {
      expect(await page.locator('#counter-status [role=status]').textContent()).toBe('正在保存…');
      expect(await page.locator('#counter-content').evaluate((el: HTMLElement) => el.inert)).toBe(
        true
      );
      expect(await page.locator('.checkout').isVisible()).toBe(true);
    } finally {
      allowSave.resolve();
    }
    await page.locator('.payment-qr').evaluate((image: HTMLImageElement) => image.decode());
    await expectSameHeader();
    expect(requests).toEqual(['POST /payments/checkout']);
    const path = new URL(page.url()).pathname;
    expect(path).toMatch(/^\/payments\/[A-Z2-7]{10}$/);
    expect(await page.title()).toContain('PayNow POS');
    expect(await page.locator('h1').evaluate((el) => el === document.activeElement)).toBe(true);
    expect(
      await page.locator('#checkout-header').evaluate((el: HTMLDetailsElement) => el.open)
    ).toBe(false);

    await page.locator(`form[action="${path}/receive"] button`).click();
    await page.locator('.badge.received').waitFor();
    expect(requests).toEqual(['POST /payments/checkout', `POST ${path}/receive`]);
    await expectSameHeader();
    await page.locator('.payment a[href="/"]').click();
    await page.locator('#amount').waitFor();
    expect(await page.locator('#amount').inputValue()).toBe('');
    await page.getByRole('button', { name: '计算器' }).click();
    await page.getByRole('dialog').waitFor();
    await page.keyboard.press('Escape');

    await page.locator(`.recent a[href="${path}"]`).click();
    await page.locator('.payment .badge.received').waitFor();
    await page.goBack();
    await page.locator('.checkout-form').waitFor();
    await page.goForward();
    await page.locator('.payment .badge.received').waitFor();
    await expectSameHeader();

    const deepLink = await browser.newPage();
    await deepLink
      .context()
      .addCookies([{ name: 'pos_session', value: app.session.split('=')[1]!, url: app.origin }]);
    const direct = await deepLink.goto(app.origin + path);
    expect(direct?.headers()['content-type']).toContain('text/html');
    await deepLink.locator('.payment .badge.received').waitFor();
    const refreshed = await page.reload();
    expect(refreshed?.headers()['content-type']).toContain('text/html');
    await page.locator('.payment .badge.received').waitFor();
    expect(
      await page.locator('#checkout-header').evaluate((el: HTMLDetailsElement) => el.open)
    ).toBe(false);
  }
);

test.skipIf(!testDatabaseUrl)(
  'lost and malformed save responses keep the draft and require explicit recovery',
  async (t) => {
    const app = await counterFixture(t);
    const { page } = await openCounter(t, app);
    const checkoutBodies: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/payments/checkout')
        checkoutBodies.push(request.postData()!);
    });
    const amount = page.locator('#amount');
    const description = page.locator('#description');
    await amount.fill('bad');
    await description.fill('Service');
    const submission = page.locator('[name=submission]');
    const original = await submission.inputValue();
    await page.locator('.checkout .primary').click();
    const error = page.locator('.checkout [role=alert]');
    await error.waitFor();
    expect(await error.evaluate((el) => document.activeElement === el)).toBe(true);
    expect(await amount.inputValue()).toBe('bad');
    expect(await description.inputValue()).toBe('Service');
    expect(await submission.inputValue()).toBe(original);

    await page.route(
      '**/payments/checkout',
      async (route) => {
        const committed = await route.fetch();
        expect(committed.ok()).toBe(true);
        await route.abort('connectionreset');
      },
      { times: 1 }
    );
    await amount.fill('12.00');
    await page.locator('.checkout .primary').click();
    const retry = page.getByRole('button', { name: 'Retry this sale' });
    await retry.waitFor();
    expect(checkoutBodies).toHaveLength(2);
    expect(await amount.inputValue()).toBe('12.00');
    expect(await description.inputValue()).toBe('Service');
    expect(await submission.inputValue()).toBe(original);
    expect((await app.pool.query('SELECT reference FROM payments')).rowCount).toBe(1);
    await retry.click();
    await page.locator('.payment-qr').waitFor();
    expect(checkoutBodies).toHaveLength(3);
    expect(checkoutBodies[2]).toBe(checkoutBodies[1]);
    expect((await app.pool.query('SELECT reference FROM payments')).rowCount).toBe(1);

    await page.route(
      '**/payments/*/receive',
      async (route) => {
        const committed = await route.fetch();
        expect(committed.ok()).toBe(true);
        await route.fulfill({ response: committed, body: '{broken' });
      },
      { times: 1 }
    );
    await page.getByRole('button', { name: 'Mark as received' }).click();
    const check = page.locator('#counter-status a');
    await check.waitFor();
    expect(await page.locator('.payment .badge.pending').isVisible()).toBe(true);
    expect(await retry.isVisible()).toBe(false);
    await check.click();
    await page.locator('.payment .badge.received').waitFor();
    expect((await app.pool.query('SELECT status, revision FROM payments')).rows).toEqual([
      { status: 'received', revision: 1 },
    ]);
  }
);

test.skipIf(!testDatabaseUrl)(
  'a delayed read cannot replace a newer view and lost sessions return to sign-in',
  async (t) => {
    const app = await counterFixture(t);
    const createCash = async (amount: string) =>
      (
        await app.post(
          '/payments/checkout',
          {
            shop: app.shop.id,
            amount,
            payment_method: 'cash',
            submission: randomUUID(),
          },
          app.session
        )
      ).headers.get('location')!;
    const first = await createCash('1.00');
    const second = await createCash('2.00');
    const { page } = await openCounter(t, app);
    const started = gate();
    const release = gate();
    const completed = gate();
    await page.route(
      app.origin + first,
      async (route) => {
        const response = await route.fetch();
        started.resolve();
        await release.promise;
        try {
          await route.fulfill({ response });
        } catch {
          // Chromium may have already dropped the superseded request.
        } finally {
          completed.resolve();
        }
      },
      { times: 1 }
    );

    await page.locator(`.recent a[href="${first}"]`).click();
    await started.promise;
    try {
      await page.locator(`.recent a[href="${second}"]`).click();
      await page.getByRole('heading', { name: 'SGD 2.00' }).waitFor();
    } finally {
      release.resolve();
    }
    await completed.promise;
    expect(new URL(page.url()).pathname).toBe(second);
    expect(await page.locator('h1').textContent()).toBe('SGD 2.00');

    await page.context().clearCookies({ name: 'pos_session' });
    await page.getByRole('link', { name: 'New sale', exact: true }).click();
    await page.getByRole('link', { name: /Google/ }).waitFor();
    expect(await page.locator('.payment').count()).toBe(0);
  }
);

test.skipIf(!testDatabaseUrl || process.env.POS_COUNTER_BENCHMARK !== '1')(
  'measure native and enhanced sale actions with tablet dimensions and mobile latency',
  async (t) => {
    const app = await counterFixture(t);
    for (const enhanced of [false, true]) {
      const { page } = await openCounter(t, app, enhanced);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 120,
        downloadThroughput: 200_000,
        uploadThroughput: 93_750,
      });
      for (let run = 1; run <= 3; run++) {
        await page.goto(app.origin);
        await page.locator('#amount').fill('8.25');
        for (const kind of ['create', 'receive'] as const) {
          const requests: Request[] = [];
          const collect = (request: Request) => {
            if (new URL(request.url()).pathname.startsWith('/payments/')) requests.push(request);
          };
          page.on('request', collect);
          const start = performance.now();
          await page
            .getByRole('button', {
              name: kind === 'create' ? 'Generate PayNow QR' : 'Mark as received',
            })
            .click();
          let feedbackMs: number | null = null;
          if (enhanced) {
            await page.getByText('Saving…', { exact: true }).waitFor();
            feedbackMs = Math.round(performance.now() - start);
          }
          await page.locator(kind === 'create' ? '.badge.pending' : '.badge.received').waitFor();
          const resultMs = Math.round(performance.now() - start);
          let qrReadyMs: number | null = null;
          if (kind === 'create') {
            await page.locator('.payment-qr').evaluate((image: HTMLImageElement) => image.decode());
            qrReadyMs = Math.round(performance.now() - start);
          }
          page.off('request', collect);
          expect(requests.map((request) => request.method())).toEqual(
            enhanced ? ['POST'] : ['POST', 'GET']
          );
          if (feedbackMs !== null) expect(feedbackMs).toBeLessThan(resultMs);
          const sizes = await Promise.all(requests.map((request) => request.sizes()));
          const responseBytes = sizes.reduce(
            (sum, size) => sum + size.responseHeadersSize + size.responseBodySize,
            0
          );
          console.log(
            JSON.stringify({
              enhanced,
              run,
              kind,
              feedbackMs,
              resultMs,
              qrReadyMs,
              requests: requests.length,
              responseBytes,
            })
          );
        }
      }
    }
  }
);
