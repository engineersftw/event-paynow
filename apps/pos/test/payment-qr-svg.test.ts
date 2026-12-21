import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jsQR from 'jsqr';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

const store = { name: 'Tea stall', proxy: '91234567', registered: 'yes', recipient: 'Recipient' };

test.skipIf(!testDatabaseUrl)('the inline QR scans at 320 px with Extra large text', async (t) => {
  const repo = new PosRepository(await testDatabase(t));
  const app = await httpApp(t, repo, '/mock-google', true);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
    await context.addCookies([{ name: 'pos_text_size', value: 'larger', url: app.origin }]);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.goto(app.origin);
    await page.getByRole('link', { name: 'Continue with Google' }).click();
    await page.getByLabel('Store name').fill(store.name);
    await page.getByLabel('Name shown to payers').fill(store.recipient);
    await page.getByLabel('PayNow UEN or Singapore mobile number').fill(store.proxy);
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Save store' }).click();
    await page.getByLabel('Amount', { exact: true }).fill('12.50');
    await page.getByRole('button', { name: 'Generate PayNow QR' }).click();
    await page.getByRole('heading', { name: 'SGD 12.50' }).waitFor();

    const qr = page.getByRole('img', { name: /Scan with a banking app/ });
    await qr.locator('svg').waitFor();
    const box = (await qr.boundingBox())!;
    assert.ok(Math.abs(box.width - box.height) < 24, JSON.stringify(box));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    const shot = PNG.sync.read(await qr.screenshot());
    const decoded = jsQR(Uint8ClampedArray.from(shot.data), shot.width, shot.height);
    assert.ok(decoded, 'the screenshot of the QR did not decode');
    assert.match(decoded.data, /0211\+6591234567/);
    assert.match(decoded.data, /540512\.50/);
  } finally {
    await browser.close();
  }
});

test.skipIf(!testDatabaseUrl)('a QR that cannot be drawn leaves the payment usable', async (t) => {
  const pool = await testDatabase(t);
  const repo = new PosRepository(pool);
  const app = await httpApp(t, repo, undefined, true);
  const session = await app.signIn('founder');
  await app.post('/shops/new', { ...store, name: 'Tea stall', recipient: 'Recipient' }, session);
  const shop = (await repo.shops(await repo.account('https://identity.example', 'founder')))[0]!;
  await app.post('/shops/select', { shop: shop.id }, session);
  const sale = await app.post(
    '/payments',
    { shop: shop.id, submission: randomUUID(), amount: '5.00' },
    session
  );
  const path = sale.headers.get('location')!;
  await pool.query('UPDATE payments SET payload = $1', ['x'.repeat(6000)]);

  const page = await (await app.get(path, session)).text();
  assert.doesNotMatch(page, /crispEdges/);
  assert.match(page, /Mark as received/);
  assert.match(page, /Void payment/);
});
