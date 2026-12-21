import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jsQR from 'jsqr';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

const store = {
  name: 'North counter',
  proxy: '91234567',
  registered: 'yes',
  recipient: 'Recipient name',
};
const otherStore = {
  name: 'South counter',
  proxy: '98765432',
  registered: 'yes',
  recipient: 'Recipient name',
};
const issuer = 'https://identity.example';

test.skipIf(!testDatabaseUrl)(
  'selects, creates, and isolates shops, including stale forms and saved payment links',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const app = await httpApp(t, repo, undefined, true);
    const owner = await app.signIn('founder');
    const founder = await repo.account(issuer, 'founder');
    assert.equal((await app.get('/', owner)).headers.get('location'), '/shops/new');
    assert.equal((await app.post('/shops/new', store, owner)).status, 303);
    const [north] = await repo.shops(founder);
    assert.ok(north);
    const fresh = await app.signIn('founder');
    assert.match(await (await app.get('/', fresh)).text(), /North counter/);
    assert.equal((await app.post('/shops/new', otherStore, owner)).status, 303);
    const [, south] = await repo.shops(founder);
    assert.ok(south);
    const selection = await app.signIn('founder');
    const picker = await (await app.get('/', selection)).text();
    assert.match(picker, /Choose a shop/);
    assert.match(picker, /South counter/);
    assert.match(
      await (await app.get('/', owner)).text(),
      /class="active-shop"[^>]*>South counter/
    );
    assert.match(
      await (await app.get('/', fresh)).text(),
      /class="active-shop"[^>]*>North counter/
    );

    const submission = randomUUID();
    const northForm = { shop: north.id, submission, amount: '12.50', description: 'North sale' };
    const sale = await app.post('/payments', northForm, fresh);
    assert.equal(sale.status, 303);
    const path = sale.headers.get('location')!;
    assert.equal((await app.post('/payments', northForm, fresh)).headers.get('location'), path);
    const quickSelection = await app.post('/shops/select', { shop: south.id }, fresh);
    assert.equal(quickSelection.status, 303);
    assert.equal(quickSelection.headers.get('location'), '/');
    const selectedHeader = (await (await app.get('/', fresh)).text()).split('</header>')[0];
    assert.ok(selectedHeader?.includes(`value="${south.id}" aria-current="true">South counter`));
    assert.equal((await app.post('/payments', northForm, fresh)).status, 409);
    assert.equal((await app.post('/store', { ...store, shop: north.id }, fresh)).status, 409);
    assert.equal(
      (await app.post(`${path}/receive`, { shop: north.id, revision: '0' }, fresh)).status,
      409
    );
    assert.equal((await app.get(`${path}/qr.png`, fresh)).status, 404);
    const switchPage = await (await app.get(path, fresh)).text();
    assert.match(switchPage, /Switch shop/);
    assert.doesNotMatch(switchPage, /North sale|crispEdges/);
    assert.doesNotMatch(await (await app.get('/', fresh)).text(), /North sale/);

    const southSale = await app.post(
      '/payments',
      { ...northForm, shop: south.id, description: 'South sale' },
      fresh
    );
    const southPath = southSale.headers.get('location')!;
    assert.notEqual(southPath, path);
    assert.equal(southSale.status, 303);
    const qr = await app.get(`${southPath}/qr.png`, fresh);
    const png = PNG.sync.read(Buffer.from(await qr.arrayBuffer()));
    const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
    assert.match(decoded ?? '', /\+6598765432/);
    assert.match(decoded ?? '', new RegExp(southPath.split('/').at(-1)!));

    const outsider = await app.signIn('outsider');
    assert.equal((await app.post('/shops/select', { shop: north.id }, outsider)).status, 404);
    assert.equal((await app.get(path, outsider)).status, 404);
    assert.equal((await app.get(`${path}/qr.png`, outsider)).status, 404);
    const emptyPicker = await (await app.get('/shops', outsider)).text();
    assert.doesNotMatch(emptyPicker, /North|South|name="shop"/);
    assert.match(emptyPicker, /<a class="all-shops" href="\/shops">All shops<\/a>/);
    const outsiderAccount = await repo.account(issuer, 'outsider');
    await pool.query('INSERT INTO shop_members VALUES ($1, $2)', [north.id, outsiderAccount]);
    assert.match(await (await app.get('/profile', outsider)).text(), /North counter/);
    await pool.query('DELETE FROM shop_members WHERE shop_id = $1 AND account_id = $2', [
      north.id,
      outsiderAccount,
    ]);
    assert.equal((await app.post('/shops/select', { shop: north.id }, outsider)).status, 404);
    assert.doesNotMatch(await (await app.get('/profile', outsider)).text(), /North counter/);
    assert.equal(
      (await app.post('/shops/select', { shop: north.id, returnTo: path }, fresh)).headers.get(
        'location'
      ),
      path
    );
    const detail = await (await app.get(path, fresh)).text();
    assert.match(detail, /North sale/);
    assert.match(detail, /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox/);
    assert.equal(
      (await pool.query('SELECT count(*)::int AS count FROM payments')).rows[0].count,
      2
    );
  }
);

test.skipIf(!testDatabaseUrl)(
  'uses the localized shop chooser and retains selection on refresh in Chromium',
  async (t) => {
    const repo = new PosRepository(await testDatabase(t));
    const app = await httpApp(t, repo, '/mock-google', true);
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      page.setDefaultTimeout(8000);
      await page.goto(app.origin);
      await page.locator('.language-menu summary').click();
      await page.getByRole('button', { name: '简体中文' }).click();
      await page.getByRole('link', { name: '使用 Google 账号登录' }).click();
      for (const name of ['North counter', 'South counter']) {
        await page.getByRole('heading', { name: '创建店铺' }).waitFor();
        await page.getByLabel('店铺名称').fill(name);
        await page.getByLabel('向付款人显示的名称').fill('收款名称');
        await page.getByLabel('PayNow 企业注册编号（UEN）或新加坡手机号码').fill('91234567');
        await page.getByRole('checkbox').check();
        await page.getByRole('button', { name: '保存店铺设置' }).click();
        await page.locator('.shop-menu summary[aria-label="切换店铺"]').click();
        await page.getByRole('link', { name: '所有店铺' }).click();
        if (name === 'North counter') await page.getByRole('link', { name: '创建店铺' }).click();
      }
      await page.getByRole('button', { name: 'North counter' }).click();
      // Let the select-and-redirect finish before reloading, or the reload races it.
      await page.locator('.active-shop', { hasText: 'North counter' }).waitFor();
      await page.reload();
      await page.locator('.active-shop', { hasText: 'North counter' }).waitFor();
      assert.equal(await page.locator('html').getAttribute('lang'), 'zh-Hans-SG');
    } finally {
      await browser.close();
    }
  }
);

test.skipIf(!testDatabaseUrl)(
  'colleagues can edit, receive, and void the same shop payments with revision guards',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const app = await httpApp(t, repo, undefined, true);
    const founder = await repo.account(issuer, 'founder');
    const colleague = await repo.account(issuer, 'colleague');
    const first = await app.signIn('founder');
    const second = await app.signIn('colleague');
    assert.equal((await app.post('/shops/new', store, first)).status, 303);
    const [shop] = await repo.shops(founder);
    assert.ok(shop);
    await pool.query('INSERT INTO shop_members VALUES ($1, $2)', [shop.id, colleague]);
    assert.equal((await app.get('/', second)).status, 200);

    const newSale = async () => {
      const sale = await app.post(
        '/payments',
        { shop: shop.id, submission: randomUUID(), amount: '12.50' },
        first
      );
      assert.equal(sale.status, 303);
      return sale.headers.get('location')!;
    };
    const path = await newSale();
    assert.equal(
      (await app.post(`${path}/amount`, { shop: shop.id, revision: '0', amount: '8.90' }, second))
        .status,
      303
    );
    assert.equal(
      (await app.post(`${path}/receive`, { shop: shop.id, revision: '0' }, first)).status,
      409
    );
    assert.equal(
      (await app.post(`${path}/receive`, { shop: shop.id, revision: '1' }, second)).status,
      303
    );
    const scope = { shopId: shop.id, account: colleague };
    const reference = path.split('/').at(-1)!;
    const received = await repo.payment(scope, reference);
    assert.equal(received?.received_by, colleague);
    assert.equal(received?.amount_cents, 890);
    assert.equal(
      (await app.post(`${path}/receive`, { shop: shop.id, revision: '1' }, first)).status,
      303
    );
    assert.deepEqual(await repo.payment(scope, reference), received);

    const race = await newSale();
    const competing = [
      app.post(`${race}/receive`, { shop: shop.id, revision: '0' }, first),
      app.post(`${race}/void`, { shop: shop.id, revision: '0' }, second),
    ];
    assert.deepEqual(
      (await Promise.all(competing)).map((response) => response.status).sort(),
      [303, 409]
    );
    const winner = await repo.payment(scope, race.split('/').at(-1)!);
    assert.equal(winner?.revision, 1);
    assert.ok(winner?.status === 'received' || winner?.status === 'voided');

    const voided = await newSale();
    assert.equal(
      (await app.post(`${voided}/void`, { shop: shop.id, revision: '0' }, second)).status,
      303
    );
    assert.match(await (await app.get(voided, first)).text(), /Voided/);
    assert.equal((await app.get(`${voided}/qr.png`, first)).status, 404);
  }
);

test.skipIf(!testDatabaseUrl)(
  'the 320 px header uses the language dropdown and a separate switch control',
  async (t) => {
    const repo = new PosRepository(await testDatabase(t));
    const app = await httpApp(t, repo, '/mock-google', true);
    const founder = await app.signIn('founder');
    assert.equal((await app.post('/shops/new', store, founder)).status, 303);
    const html = await (await app.get('/', founder)).text();
    assert.match(html, /<summary[^>]*>.*<span>EN<\/span>/s);
    assert.doesNotMatch(html, /href="\/shop\/invite"/);
    assert.match(html, /<a href="\/" class="active-shop"[^>]*>North counter<\/a>/);
    assert.match(html, /<summary aria-label="Switch shop">/);

    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
      page.setDefaultTimeout(8000);
      await page.goto(app.origin);
      await page.getByRole('link', { name: 'Continue with Google' }).click();
      for (const name of ['North counter', 'South counter']) {
        await page.getByLabel('Store name').fill(name);
        await page.getByLabel('Name shown to payers').fill('Recipient name');
        await page.getByLabel('PayNow UEN or Singapore mobile number').fill('91234567');
        await page.getByRole('checkbox').check();
        await page.getByRole('button', { name: 'Save store' }).click();
        await page.locator('.shop-menu summary[aria-label="Switch shop"]').click();
        await page.getByRole('link', { name: 'All shops' }).click();
        if (name === 'North counter')
          await page.getByRole('link', { name: 'Create a shop' }).click();
      }
      const header = await page.locator('header').boundingBox();
      assert.ok(header && header.height < 170, `header is ${header?.height}px tall`);
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth));
      const buttons = await page.locator('.shop-list .shop-choice').all();
      assert.equal(buttons.length, 2);
      const boxes = await Promise.all(buttons.map((button) => button.boundingBox()));
      assert.ok(boxes.every((box) => box && box.height >= 44));
      assert.ok(boxes[1]!.y - (boxes[0]!.y + boxes[0]!.height) >= 8);
      await page.locator('.language-menu summary').click();
      await page.getByRole('button', { name: '简体中文' }).click();
      assert.equal(await page.locator('.language-menu summary span').textContent(), '中');
    } finally {
      await browser.close();
    }
  }
);

test.skipIf(!testDatabaseUrl)(
  'store settings list shopkeepers, hold the invite action, and manage removal and leaving',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const app = await httpApp(t, repo, undefined, true);
    const first = await app.signIn('founder');
    const second = await app.signIn('colleague');
    assert.equal((await app.post('/shops/new', store, first)).status, 303);
    const founder = await repo.account(issuer, 'founder');
    const colleague = await repo.account(issuer, 'colleague');
    const [shop] = await repo.shops(founder);
    assert.ok(shop);
    await pool.query('INSERT INTO shop_members (shop_id, account_id) VALUES ($1, $2)', [
      shop.id,
      colleague,
    ]);
    await app.post('/shops/select', { shop: shop.id }, second);

    const settings = await (await app.get('/store', first)).text();
    assert.match(settings, /Shopkeepers/);
    assert.match(settings, /User founder/);
    assert.match(settings, /colleague@example\.com/);
    assert.match(settings, /badge you">You</);
    assert.match(settings, /Invite a shopkeeper/);
    assert.match(settings, /Create invite link/);
    assert.equal((await app.get('/shop/invite', first)).headers.get('location'), '/store');

    const confirm = await app.get(`/store/members/${colleague}/remove`, first);
    assert.match(await confirm.text(), /Remove User colleague from North counter\?/);
    assert.match(
      await (await app.get(`/store/members/${founder}/remove`, first)).text(),
      /Leave North counter\?/
    );
    // A form rendered for another shop is refused and removes nobody.
    assert.equal(
      (await app.post(`/store/members/${colleague}/remove`, { shop: randomUUID() }, first)).status,
      409
    );
    assert.equal((await repo.members(shop.id)).length, 2);

    const removed = await app.post(`/store/members/${colleague}/remove`, { shop: shop.id }, first);
    assert.equal(removed.headers.get('location'), '/store');
    assert.equal(await repo.shop(colleague, shop.id), undefined);
    assert.equal((await app.get('/store', second)).headers.get('location'), '/');

    // The last member cannot be removed or leave, even with a forged request.
    const last = await app.post(`/store/members/${founder}/remove`, { shop: shop.id }, first);
    assert.equal(last.status, 409);
    assert.equal((await repo.members(shop.id)).length, 1);
    const alone = await (await app.get('/store', first)).text();
    assert.doesNotMatch(alone, /\/remove"/);

    // Leaving moves a member out and back to their other shops.
    await pool.query('INSERT INTO shop_members (shop_id, account_id) VALUES ($1, $2)', [
      shop.id,
      colleague,
    ]);
    await app.post('/shops/select', { shop: shop.id }, second);
    const left = await app.post(`/store/members/${colleague}/remove`, { shop: shop.id }, second);
    assert.equal(left.headers.get('location'), '/');
    assert.equal(await repo.shop(colleague, shop.id), undefined);
  }
);

test.skipIf(!testDatabaseUrl)(
  'the payment page shows who created, received and voided a sale',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const app = await httpApp(t, repo, undefined, true);
    const first = await app.signIn('founder');
    const second = await app.signIn('colleague');
    assert.equal((await app.post('/shops/new', store, first)).status, 303);
    const founder = await repo.account(issuer, 'founder');
    const colleague = await repo.account(issuer, 'colleague');
    const [shop] = await repo.shops(founder);
    assert.ok(shop);
    await pool.query('INSERT INTO shop_members (shop_id, account_id) VALUES ($1, $2)', [
      shop.id,
      colleague,
    ]);
    await app.post('/shops/select', { shop: shop.id }, second);
    const page = (reference: string, cookie: string) =>
      app.get(`/payments/${reference}`, cookie).then((response) => response.text());

    // Created by the founder, received by the colleague.
    const created = await app.post(
      '/payments',
      { amount: '12.50', submission: randomUUID(), shop: shop.id },
      first
    );
    const received = created.headers.get('location')!.split('/').at(-1)!;
    assert.match(await page(received, first), /Created by<\/dt><dd>User founder</);
    assert.equal(
      (await app.post(`/payments/${received}/receive`, { revision: '0', shop: shop.id }, second))
        .status,
      303
    );
    const done = await page(received, second);
    assert.match(done, /Created by<\/dt><dd>User founder</);
    assert.match(done, /Received by<\/dt><dd>User colleague</);
    assert.doesNotMatch(done, /Voided by/);

    // Created by the colleague (no name, only an email), voided by the founder.
    await pool.query('UPDATE accounts SET name = NULL WHERE id = $1', [colleague]);
    const sale = await app.post(
      '/payments',
      { amount: '5.00', submission: randomUUID(), shop: shop.id },
      second
    );
    const voided = sale.headers.get('location')!.split('/').at(-1)!;
    await app.post(`/payments/${voided}/void`, { revision: '0', shop: shop.id }, first);
    const gone = await page(voided, first);
    assert.match(gone, /Created by<\/dt><dd>colleague@example\.com</);
    assert.match(gone, /Voided by<\/dt><dd>User founder</);

    // No stored profile at all, and a sale made before creators were recorded.
    await pool.query('UPDATE accounts SET email = NULL WHERE id = $1', [colleague]);
    assert.match(await page(voided, first), /Created by<\/dt><dd>Shopkeeper</);
    await pool.query('UPDATE payments SET created_by = NULL WHERE reference = $1', [received]);
    assert.doesNotMatch(await page(received, first), /Created by/);

    // Chinese labels, unchanged names.
    const chinese = `${first}; pos_locale=zh-Hans-SG`;
    assert.match(await page(voided, chinese), /作废人<\/dt><dd>User founder</);
  }
);
