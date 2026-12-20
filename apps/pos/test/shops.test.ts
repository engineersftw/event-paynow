import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jsQR from 'jsqr';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

const store = { name: 'North counter', proxy: '91234567', registered: 'yes' };
const otherStore = { name: 'South counter', proxy: '98765432', registered: 'yes' };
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
    assert.match(await (await app.get('/', owner)).text(), /Switch shop: South counter/);
    assert.match(await (await app.get('/', fresh)).text(), /Switch shop: North counter/);

    const submission = randomUUID();
    const northForm = { shop: north.id, submission, amount: '12.50', description: 'North sale' };
    const sale = await app.post('/payments', northForm, fresh);
    assert.equal(sale.status, 303);
    const path = sale.headers.get('location')!;
    assert.equal((await app.post('/payments', northForm, fresh)).headers.get('location'), path);
    assert.equal((await app.post('/shops/select', { shop: south.id }, fresh)).status, 303);
    assert.equal((await app.post('/payments', northForm, fresh)).status, 409);
    assert.equal((await app.post('/store', { ...store, shop: north.id }, fresh)).status, 409);
    assert.equal(
      (await app.post(`${path}/receive`, { shop: north.id, revision: '0' }, fresh)).status,
      409
    );
    assert.equal((await app.get(`${path}/qr.png`, fresh)).status, 404);
    const switchPage = await (await app.get(path, fresh)).text();
    assert.match(switchPage, /Switch shop/);
    assert.doesNotMatch(switchPage, /North sale|data:image/);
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
    assert.doesNotMatch(await (await app.get('/shops', outsider)).text(), /North|South/);
    assert.equal(
      (await app.post('/shops/select', { shop: north.id, returnTo: path }, fresh)).headers.get(
        'location'
      ),
      path
    );
    const detail = await (await app.get(path, fresh)).text();
    assert.match(detail, /North sale/);
    assert.match(detail, /data:image\/png;base64/);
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
      await page.getByRole('button', { name: '简体中文' }).click();
      await page.getByRole('link', { name: '使用 Google 账号登录' }).click();
      for (const name of ['North counter', 'South counter']) {
        await page.getByRole('heading', { name: '创建店铺' }).waitFor();
        await page.getByLabel('店铺名称').fill(name);
        await page.getByLabel('PayNow 企业注册编号（UEN）或新加坡手机号码').fill('91234567');
        await page.getByRole('checkbox').check();
        await page.getByRole('button', { name: '保存店铺设置' }).click();
        await page.getByRole('link', { name: `切换店铺: ${name}` }).click();
        if (name === 'North counter') await page.getByRole('link', { name: '创建店铺' }).click();
      }
      await page.getByRole('button', { name: 'North counter' }).click();
      await page.reload();
      await page.getByRole('link', { name: '切换店铺: North counter' }).waitFor();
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
