import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

const issuer = 'https://identity.example';
const north = {
  name: 'North counter',
  proxy: '91234567',
  registered: 'yes',
  recipient: 'Recipient name',
};
const south = {
  name: 'South counter',
  proxy: '98765432',
  registered: 'yes',
  recipient: 'Recipient name',
};

async function setup(t: Parameters<typeof httpApp>[0]) {
  const pool = await testDatabase(t as never);
  const repo = new PosRepository(pool);
  const app = await httpApp(t, repo, undefined, true);
  const session = await app.signIn('founder');
  const founder = await repo.account(issuer, 'founder');
  await app.post('/shops/new', north, session);
  await app.post('/shops/new', south, session);
  const shops = await repo.shops(founder);
  const northShop = shops.find((shop) => shop.display_name === 'North counter')!;
  const southShop = shops.find((shop) => shop.display_name === 'South counter')!;
  return { pool, repo, app, session, founder, northShop, southShop };
}

const sell = (app: Awaited<ReturnType<typeof setup>>['app'], session: string, shop: string) =>
  app.post(
    '/payments',
    { shop, submission: randomUUID(), amount: '5.00', description: 'Tea' },
    session
  );

test.skipIf(!testDatabaseUrl)(
  'a deactivated shop is read-only and leaves the header menu',
  async (t) => {
    const { repo, app, session, founder, northShop, southShop } = await setup(t);
    assert.ok(northShop.is_active);
    await app.post('/shops/select', { shop: northShop.id }, session);
    const sale = await sell(app, session, northShop.id);
    assert.equal(sale.status, 303);
    const path = sale.headers.get('location')!;
    const staleForm = { shop: northShop.id, submission: randomUUID(), amount: '1.00' };

    assert.equal(
      (await app.post('/store/status', { shop: southShop.id, active: 'no' }, session)).status,
      409
    );
    assert.equal(
      (await app.post('/store/status', { shop: northShop.id, active: 'no' }, session)).status,
      303
    );
    assert.equal((await repo.shop(founder, northShop.id))?.is_active, false);

    const header = (await (await app.get('/', session)).text()).split('</header>')[0]!;
    assert.doesNotMatch(header, /<button class="shop-choice"[^>]*>North counter/);
    assert.match(header, /<button class="shop-choice"[^>]*>South counter/);
    const list = await (await app.get('/shops', session)).text();
    assert.match(list, /North counter <span class="badge inactive">Inactive<\/span>/);

    const checkout = await (await app.get('/', session)).text();
    assert.match(checkout, /This shop is inactive/);
    assert.doesNotMatch(checkout, /name="amount"/);
    const detail = await (await app.get(path, session)).text();
    assert.match(detail, /<span>SGD<\/span> 5\.00/);
    assert.doesNotMatch(detail, /\/receive|payment-qr/);
    assert.equal((await app.get(`/reports?shop=${northShop.id}`, session)).status, 200);
    assert.equal((await app.get('/store', session)).status, 200);

    for (const [route, body] of [
      ['/payments', staleForm],
      ['/payments/checkout', { ...staleForm, payment_method: 'cash' }],
      [`${path}/receive`, { shop: northShop.id, revision: '0' }],
      [`${path}/void`, { shop: northShop.id, revision: '0' }],
      [`${path}/amount`, { shop: northShop.id, revision: '0', amount: '2.00' }],
    ] as const) {
      const refused = await app.post(route, body, session);
      assert.equal(refused.status, 409, route);
      assert.match(await refused.text(), /inactive/);
    }
    assert.equal((await repo.recent({ shopId: northShop.id, account: founder })).length, 1);

    // Selecting an inactive shop still works, and settings can still be edited.
    assert.equal(
      (await app.post('/store', { ...north, name: 'North counter', shop: northShop.id }, session))
        .status,
      303
    );

    assert.equal(
      (await app.post('/store/status', { shop: northShop.id, active: 'yes' }, session)).status,
      303
    );
    assert.equal((await sell(app, session, northShop.id)).status, 303);
    assert.match(
      (await (await app.get('/', session)).text()).split('</header>')[0]!,
      /<button class="shop-choice"[^>]*>North counter/
    );
  }
);

test.skipIf(!testDatabaseUrl)('a stranger cannot change another shop status', async (t) => {
  const { repo, app, northShop, founder } = await setup(t);
  const stranger = await app.signIn('stranger');
  await app.post('/shops/new', { ...south, name: 'Elsewhere' }, stranger);
  assert.equal(
    (await app.post('/store/status', { shop: northShop.id, active: 'no' }, stranger)).status,
    409
  );
  assert.equal((await repo.shop(founder, northShop.id))?.is_active, true);
  assert.equal(
    await repo.setShopActive(await repo.account(issuer, 'stranger'), northShop.id, false),
    false
  );
});

test.skipIf(!testDatabaseUrl)(
  'reset deletes only the typed-and-confirmed shop sales',
  async (t) => {
    const { pool, repo, app, session, founder, northShop, southShop } = await setup(t);
    await app.post('/shops/select', { shop: northShop.id }, session);
    await sell(app, session, northShop.id);
    await app.post(
      '/payments/cash',
      { shop: northShop.id, submission: randomUUID(), amount: '3.00' },
      session
    );
    await app.post('/shops/select', { shop: southShop.id }, session);
    await sell(app, session, southShop.id);
    await app.post('/shops/select', { shop: northShop.id }, session);

    const page = await (await app.get('/store/reset', session)).text();
    assert.match(page, /permanently deletes every payment of North counter/);
    assert.equal((await repo.recent({ shopId: northShop.id, account: founder })).length, 2);

    for (const confirm of ['', 'South counter', 'north']) {
      const wrong = await app.post('/store/reset', { shop: northShop.id, confirm }, session);
      assert.equal(wrong.status, 422);
      assert.match(await wrong.text(), /Nothing was deleted/);
    }
    assert.equal(
      (await app.post('/store/reset', { shop: southShop.id, confirm: 'North counter' }, session))
        .status,
      409
    );
    const outsider = await app.signIn('outsider');
    assert.notEqual(
      (await app.post('/store/reset', { shop: northShop.id, confirm: 'North counter' }, outsider))
        .status,
      303
    );
    assert.equal((await repo.recent({ shopId: northShop.id, account: founder })).length, 2);

    assert.doesNotMatch(await (await app.get('/store', session)).text(), /Last reset/);
    assert.equal(
      (await app.post('/store/reset', { shop: northShop.id, confirm: 'North counter' }, session))
        .status,
      303
    );
    assert.equal((await repo.recent({ shopId: northShop.id, account: founder })).length, 0);
    assert.equal((await repo.recent({ shopId: southShop.id, account: founder })).length, 1);
    assert.equal((await repo.shop(founder, northShop.id))?.display_name, 'North counter');
    assert.match(await (await app.get('/', session)).text(), /No payments|name="amount"/);

    // The reset is recorded and shown in Store settings, in both languages.
    const trail = await (await app.get('/store', session)).text();
    assert.match(trail, /Last reset [^<]+ SGT by User founder\./);
    assert.match(
      await (await app.get('/store', `${session}; pos_locale=zh-Hans-SG`)).text(),
      /上次重置：[^<]+（新加坡时间），操作人：User founder。/
    );
    assert.deepEqual(
      (await pool.query('SELECT last_reset_by FROM stores WHERE id = $1', [northShop.id])).rows[0],
      { last_reset_by: founder }
    );

    // Reset is also allowed on an inactive shop.
    await sell(app, session, northShop.id);
    await app.post('/store/status', { shop: northShop.id, active: 'no' }, session);
    assert.equal(
      (await app.post('/store/reset', { shop: northShop.id, confirm: 'North counter' }, session))
        .status,
      303
    );
    assert.equal((await repo.recent({ shopId: northShop.id, account: founder })).length, 0);
  }
);

test.skipIf(!testDatabaseUrl)(
  'management pages fit 320 px at Extra large in both languages',
  async (t) => {
    const { app, session, northShop } = await setup(t);
    await app.post('/store/status', { shop: northShop.id, active: 'no' }, session);
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 320, height: 650 } });
      for (const locale of ['en-SG', 'zh-Hans-SG']) {
        await page.context().addCookies([
          { name: 'pos_session', value: session.slice('pos_session='.length), url: app.origin },
          { name: 'pos_text_size', value: 'larger', url: app.origin },
          { name: 'pos_locale', value: locale, url: app.origin },
        ]);
        await app.post('/shops/select', { shop: northShop.id }, session);
        for (const path of ['/', '/shops', '/store', '/store/reset']) {
          await page.goto(app.origin + path);
          const width = await page.evaluate(() => document.documentElement.scrollWidth);
          assert.ok(width <= 320, `${locale} ${path} scrolls sideways: ${width}`);
        }
      }
    } finally {
      await browser.close();
    }
  }
);
