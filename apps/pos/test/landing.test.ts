import { randomUUID } from 'node:crypto';
import { get as httpGet, type IncomingMessage } from 'node:http';
import { Pool } from 'pg';
import { chromium } from 'playwright';
import { expect, test } from 'vitest';
import { posPreview } from '../src/brand';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

test('explains checkout and offers keyboard-accessible sign-in on a narrow screen', async (t) => {
  const pool = new Pool();
  t.onTestFinished(() => pool.end());
  const repository = new PosRepository(pool);
  const { get, origin } = await httpApp(t, repository, undefined, true);
  const signedOut = await get('/');
  expect(signedOut.status).toBe(200);
  expect(signedOut.headers.get('cache-control')).toBe('no-store');
  const html = await signedOut.text();
  expect(html).toContain('fixed-amount QR');
  expect(html).toContain('Check the credit in your banking app');
  expect(html).toContain('select Record cash received after taking the money');
  expect(html).toContain('download CSV reports');
  expect(html).toContain('href="/auth/google"');

  const legacy = await httpApp(t, repository);
  expect(await (await legacy.get('/')).text()).not.toContain('download CSV reports');

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 780 } });
    await page.goto(origin);
    expect(await page.getByRole('link', { name: 'PayNow POS' }).isVisible()).toBe(true);
    const signIn = page.getByRole('link', { name: 'Continue with Google' });
    expect((await signIn.boundingBox())?.y).toBeLessThan(600);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

    await page.keyboard.press('Tab');
    expect(await page.locator(':focus').getAttribute('class')).toBe('brand');
    await page.keyboard.press('Tab');
    expect(await page.locator(':focus').getAttribute('aria-label')).toBe('Text size: Standard');
    await page.keyboard.press('Tab');
    expect(await page.locator(':focus').getAttribute('aria-label')).toBe('Language');
    await page.keyboard.press('Tab');
    expect(await page.locator(':focus').getAttribute('href')).toBe('/auth/google');

    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: '简体中文' }).click();
    await page.getByRole('heading', { name: '在柜台使用 PayNow 收款' }).waitFor();
    expect(await page.locator('html').getAttribute('lang')).toBe('zh-Hans-SG');
    expect(await page.getByText(/收到现金后，选择「记录现金收款」/).isVisible()).toBe(true);
    expect(
      await page.getByRole('link', { name: '使用 Google 账号登录' }).getAttribute('href')
    ).toBe('/auth/google');
    expect(await page.locator('meta[property="og:locale"]').getAttribute('content')).toBe('zh_SG');

    await page.goto(`${origin}${posPreview.path}`);
    expect(await page.evaluate(() => document.querySelector('img')?.naturalWidth)).toBe(1200);
    expect(await page.evaluate(() => document.querySelector('img')?.naturalHeight)).toBe(630);
  } finally {
    await browser.close();
  }
});

test('the raw landing HTML publishes social metadata using the configured origin', async (t) => {
  const pool = new Pool();
  t.onTestFinished(() => pool.end());
  const { get, origin } = await httpApp(t, new PosRepository(pool));
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    httpGet(origin, { headers: { host: 'untrusted.example' } }, resolve).on('error', reject);
  });
  expect(response.statusCode).toBe(200);
  response.setEncoding('utf8');
  let body = '';
  for await (const chunk of response) body += chunk;
  const head = body.split('</head>')[0]!;
  const imageUrl = `${origin}${posPreview.path}`;
  expect(head).toContain(`<link rel="canonical" href="${origin}/">`);
  expect(head).toContain(`<meta property="og:url" content="${origin}/">`);
  expect(head).toContain(`<meta property="og:image" content="${imageUrl}">`);
  expect(head).not.toContain('untrusted.example');
  expect(head).toContain(
    'property="og:title" content="Accept PayNow at your counter · PayNow POS"'
  );
  expect(head).toContain(
    'property="og:description" content="Generate PayNow QRs or record cash sales'
  );
  expect(head).toContain('property="og:type" content="website"');
  expect(head).toContain('property="og:site_name" content="PayNow POS"');
  expect(head).toContain('property="og:locale" content="en_SG"');
  expect(head).toContain('property="og:image:type" content="image/jpeg"');
  expect(head).toContain('property="og:image:width" content="1200"');
  expect(head).toContain('property="og:image:height" content="630"');
  expect(head).toContain('property="og:image:alt" content="PayNow POS wordmark');
  expect(head).toContain('name="twitter:card" content="summary_large_image"');
  expect(head).toContain(`name="twitter:image" content="${imageUrl}"`);
  const image = await get(new URL(imageUrl).pathname);
  expect(image.status).toBe(200);
  expect(image.headers.get('content-type')).toBe('image/jpeg');
  expect(new Uint8Array(await image.arrayBuffer()).slice(0, 3)).toEqual(
    new Uint8Array([0xff, 0xd8, 0xff])
  );
});

test.skipIf(!testDatabaseUrl)(
  'the POS home keeps the signed-in checkout and shop flows',
  async (t) => {
    const app = await httpApp(t, new PosRepository(await testDatabase(t)), undefined, true);
    const session = await app.signIn('landing-owner');
    expect((await app.get('/', session)).headers.get('location')).toBe('/shops/new');
    const store = {
      name: 'First counter',
      proxy: '91234567',
      registered: 'yes',
      recipient: 'Recipient name',
    };
    expect((await app.post('/shops/new', store, session)).status).toBe(303);
    const checkout = await (await app.get('/', session)).text();
    expect(checkout).toContain('action="/payments/checkout"');
    expect(checkout).toContain('alt="PayNow POS"');
    expect(checkout).not.toContain('Accept PayNow at your counter');
    expect(checkout).not.toContain('property="og:');
    const shop = checkout.match(/name="shop" value="([^"]+)"/)?.[1];
    expect(shop).toBeTruthy();
    const payment = await app.post(
      '/payments',
      { submission: randomUUID(), shop: shop!, amount: '14.20', description: 'Private sale' },
      session
    );
    expect(payment.status).toBe(303);
    for (const path of ['/reports', payment.headers.get('location')!]) {
      const response = await app.get(path, session);
      expect(response.status).toBe(200);
      const html = await response.text();
      expect(html).toContain('Private sale');
      expect(html.split('</head>')[0]).not.toMatch(/property="og:|Private sale|First counter/);
    }

    expect(
      (await app.post('/shops/new', { ...store, name: 'Second counter' }, session)).status
    ).toBe(303);
    const fresh = await app.signIn('landing-owner');
    const chooser = await (await app.get('/', fresh)).text();
    expect(chooser).toContain('Choose a shop');
    expect(chooser).toContain('Second counter');
    expect((await app.post('/auth/sign-out', {}, fresh)).headers.get('location')).toBe('/');
    expect(await (await app.get('/', fresh)).text()).toContain('Accept PayNow at your counter');

    const protectedPage = await app.get('/reports', fresh);
    expect(protectedPage.status).toBe(401);
    expect(await protectedPage.text()).not.toMatch(/First counter|Second counter|Total billed/);
    const invite = await app.get('/invite/open', fresh);
    expect(invite.status).toBe(200);
    expect(await invite.text()).not.toContain('Accept PayNow at your counter');
  }
);
