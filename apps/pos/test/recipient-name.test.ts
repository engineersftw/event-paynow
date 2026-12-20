import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

const base = { name: 'Counter 2', proxy: '91234567', registered: 'yes' };

test.skipIf(!testDatabaseUrl).for([false, true])(
  'the recipient name is required, validated and kept (shared shops: %s)',
  async (shared, t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const app = await httpApp(t, repo, undefined, shared);
    const session = await app.signIn('owner');
    const route = shared ? '/shops/new' : '/store';
    for (const recipient of [undefined, '', '   ', 'x'.repeat(81), 'bad\0name']) {
      const form = recipient === undefined ? base : { ...base, recipient };
      const refused = await app.post(route, form, session);
      assert.equal(refused.status, 422, JSON.stringify(recipient));
      const html = await refused.text();
      assert.match(html, /Enter the name shown to payers/);
      assert.match(html, /value="Counter 2"/);
    }
    assert.equal((await pool.query('SELECT 1 FROM stores')).rowCount, 0);

    const kept = await app.post(route, { ...base, recipient: 'x'.repeat(81) }, session);
    assert.match(await kept.text(), new RegExp(`value="${'x'.repeat(81)}"`));

    assert.equal(
      (await app.post(route, { ...base, recipient: '  收款名称 Ltd  ' }, session)).status,
      303
    );
    assert.equal(
      (await pool.query('SELECT recipient_name FROM stores')).rows[0].recipient_name,
      '收款名称 Ltd'
    );
    const form = await (await app.get('/store', session)).text();
    assert.match(form, /id="recipient"[^>]*required[^>]*value="收款名称 Ltd"/);
    const shop = shared ? (await pool.query('SELECT id FROM stores')).rows[0].id : undefined;
    const edit = (recipient: string) =>
      app.post('/store', { ...base, recipient, ...(shop ? { shop } : {}) }, session);
    assert.equal((await edit('')).status, 422);
    assert.equal((await edit('Second name')).status, 303);
  }
);

test.skipIf(!testDatabaseUrl)(
  'the name is saved on each payment and shown below the QR',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const app = await httpApp(t, repo, undefined, true);
    const session = await app.signIn('owner');
    await app.post('/shops/new', { ...base, recipient: 'Ivy <Creations> & Co' }, session);
    const shop = (await pool.query('SELECT id FROM stores')).rows[0].id as string;
    const sell = async (extra: Record<string, string> = {}, route = '/payments') =>
      (
        await app.post(route, { shop, submission: randomUUID(), amount: '9.00', ...extra }, session)
      ).headers.get('location')!;
    const get = async (path: string) => (await app.get(path, session)).text();

    const first = await sell({ description: 'Bracelet' });
    const html = await get(first);
    const qr = html.indexOf('class="payment-qr"');
    const name = html.indexOf('<p class="recipient">Ivy &lt;Creations&gt; &amp; Co</p>');
    const note = html.indexOf('make sure you are paying the correct recipient');
    const receive = html.indexOf('/receive"');
    assert.ok(qr > 0 && name > qr && note > name && receive > note, 'name and note follow the QR');
    assert.doesNotMatch(html, /Ivy <Creations>/);

    assert.equal(
      (await app.post('/store', { ...base, recipient: 'New Name', shop }, session)).status,
      303
    );
    assert.match(await get(first), /Ivy &lt;Creations&gt; &amp; Co/);
    const second = await get(await sell());
    assert.match(second, /<p class="recipient">New Name<\/p>/);
    assert.doesNotMatch(second, /Ivy &lt;/);

    const chinese = await (await app.get(first, `${session}; pos_locale=zh-Hans-SG`)).text();
    assert.match(chinese, /付款前，请确认收款方无误/);

    const cash = await get(await sell({ payment_method: 'cash' }, '/payments/checkout'));
    assert.doesNotMatch(cash, /class="recipient"|correct recipient/);
    const received = await sell();
    await app.post(`${received}/receive`, { shop, revision: '0' }, session);
    assert.doesNotMatch(await get(received), /class="recipient"/);
    const voided = await sell();
    await app.post(`${voided}/void`, { shop, revision: '0' }, session);
    assert.doesNotMatch(await get(voided), /class="recipient"/);
    const frozen = await sell();
    await app.post('/store/status', { shop, active: 'no' }, session);
    assert.doesNotMatch(await get(frozen), /class="recipient"/);
  }
);

test.skipIf(!testDatabaseUrl)(
  'shops without a recipient name keep selling with a notice',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const app = await httpApp(t, repo, undefined, true);
    const session = await app.signIn('legacy');
    const account = await repo.account('https://identity.example', 'legacy');
    const created = await repo.createShop(account, {
      display_name: 'Old shop',
      proxy_type: 'mobile',
      proxy_value: '+6591234567',
    });
    await app.post('/shops/select', { shop: created.id }, session);
    const checkout = await (await app.get('/', session)).text();
    assert.match(checkout, /Add the name shown to payers[\s\S]*href="\/store">Open Store settings/);
    const sale = await app.post(
      '/payments',
      { shop: created.id, submission: randomUUID(), amount: '4.00' },
      session
    );
    assert.equal(sale.status, 303);
    const page = await (await app.get(sale.headers.get('location')!, session)).text();
    assert.match(page, /class="payment-qr"/);
    assert.doesNotMatch(page, /class="recipient"|correct recipient/);
    assert.equal((await app.post('/store', { ...base, shop: created.id }, session)).status, 422);
    assert.equal(
      (await app.post('/store', { ...base, recipient: 'Old Shop Pte', shop: created.id }, session))
        .status,
      303
    );
    assert.doesNotMatch(await (await app.get('/', session)).text(), /Add the name shown to payers/);
  }
);

test.skipIf(!testDatabaseUrl)('a long recipient name wraps below the QR at 320 px', async (t) => {
  const pool = await testDatabase(t);
  const repo = new PosRepository(pool);
  const app = await httpApp(t, repo, undefined, true);
  const session = await app.signIn('owner');
  const long = `${'Longname'.repeat(9)} ${'店铺'.repeat(20)}`;
  await app.post('/shops/new', { ...base, recipient: long.slice(0, 80) }, session);
  const shop = (await pool.query('SELECT id FROM stores')).rows[0].id as string;
  const path = (
    await app.post('/payments', { shop, submission: randomUUID(), amount: '9.00' }, session)
  ).headers.get('location')!;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 650 } });
    for (const locale of ['en-SG', 'zh-Hans-SG']) {
      await page.context().addCookies([
        { name: 'pos_session', value: session.slice('pos_session='.length), url: app.origin },
        { name: 'pos_text_size', value: 'larger', url: app.origin },
        { name: 'pos_locale', value: locale, url: app.origin },
      ]);
      await page.goto(app.origin + path);
      assert.ok(
        (await page.evaluate(() => document.documentElement.scrollWidth)) <= 320,
        `${locale} scrolls sideways`
      );
      const qr = await page.locator('.payment-qr').boundingBox();
      const name = await page.locator('.recipient').boundingBox();
      assert.ok(qr && name && name.y >= qr.y + qr.height, `${locale} name not below the QR`);
      assert.ok(name.x + name.width <= 320, `${locale} name overflows`);
    }
  } finally {
    await browser.close();
  }
});

test.skipIf(!testDatabaseUrl)(
  'the recipient field explains the bank-registered name',
  async (t) => {
    const pool = await testDatabase(t);
    const app = await httpApp(t, new PosRepository(pool), undefined, true);
    const session = await app.signIn('owner');
    for (const [cookie, help] of [
      [
        '',
        /Enter the name your bank has on record[\s\S]*hide some letters of an individual’s name with X/,
      ],
      [
        '; pos_locale=zh-Hans-SG',
        /请填写银行记录中与此 PayNow 号码或 UEN 对应的名称[\s\S]*用 X 隐藏个人姓名中的部分字母/,
      ],
    ] as const) {
      for (const path of ['/shops/new', '/store']) {
        const response = await app.get(path, `${session}${cookie}`);
        if (response.status !== 200) continue;
        const html = await response.text();
        assert.match(html, /<input id="recipient"[^>]*aria-describedby="recipient-help"/);
        assert.match(html, new RegExp(`<p id="recipient-help" class="muted">${help.source}`));
      }
    }
  }
);

test.skipIf(!testDatabaseUrl)(
  'the recipient help text wraps at 320 px with Extra large text',
  async (t) => {
    const pool = await testDatabase(t);
    const app = await httpApp(t, new PosRepository(pool), undefined, true);
    const session = await app.signIn('owner');
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 320, height: 650 } });
      for (const locale of ['en-SG', 'zh-Hans-SG']) {
        await page.context().addCookies([
          { name: 'pos_session', value: session.slice('pos_session='.length), url: app.origin },
          { name: 'pos_text_size', value: 'larger', url: app.origin },
          { name: 'pos_locale', value: locale, url: app.origin },
        ]);
        await page.goto(`${app.origin}/shops/new`);
        assert.ok(await page.locator('#recipient-help').isVisible());
        assert.ok(
          (await page.evaluate(() => document.documentElement.scrollWidth)) <= 320,
          `${locale} scrolls sideways`
        );
      }
    } finally {
      await browser.close();
    }
  }
);
