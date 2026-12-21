import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

const issuer = 'https://identity.example';
const store = { name: 'Tea stall', proxy: '91234567', registered: 'yes', recipient: 'Recipient' };

async function setup(t: Parameters<typeof httpApp>[0]) {
  const repo = new PosRepository(await testDatabase(t as never));
  const app = await httpApp(t, repo, undefined, true);
  const session = await app.signIn('founder');
  await app.post('/shops/new', store, session);
  const shop = (await repo.shops(await repo.account(issuer, 'founder')))[0]!;
  await app.post('/shops/select', { shop: shop.id }, session);
  return { repo, app, session, shop };
}

test.skipIf(!testDatabaseUrl)(
  'shopkeepers add, rename and delete tags in Store settings',
  async (t) => {
    const { app, session, shop, repo } = await setup(t);
    const scope = { account: (await repo.account(issuer, 'founder')) as string, shopId: shop.id };
    const post = (path: string, body: Record<string, string>) =>
      app.post(path, { shop: shop.id, ...body }, session);

    assert.equal((await post('/store/tags', { name: '  Gift ' })).status, 303);
    assert.equal((await post('/store/tags', { name: 'Jewlery' })).status, 303);
    const duplicate = await post('/store/tags', { name: 'gift' });
    assert.equal(duplicate.status, 422);
    assert.match(await duplicate.text(), /That tag already exists/);
    assert.equal((await post('/store/tags', { name: '   ' })).status, 422);
    assert.deepEqual(
      (await repo.shopTags(scope)).map((tag) => tag.label),
      ['Gift', 'Jewlery']
    );

    // A sale carries both tags.
    const sale = await post('/payments', {
      submission: randomUUID(),
      amount: '5.00',
      tags: 'Gift\nJewlery',
    });
    assert.equal(sale.status, 303);
    const [gift, jewlery] = await repo.shopTags(scope);
    assert.deepEqual([gift!.sales, jewlery!.sales], [1, 1]);

    // Rename keeps the sale linked; a collision keeps the typed text and changes nothing.
    assert.equal((await post(`/store/tags/${jewlery!.id}`, { name: 'Jewelry' })).status, 303);
    const clash = await post(`/store/tags/${jewlery!.id}`, { name: 'GIFT' });
    assert.equal(clash.status, 422);
    assert.match(await clash.text(), /value="GIFT"/);
    const afterRename = await repo.shopTags(scope);
    assert.deepEqual(
      afterRename.map((tag) => [tag.label, tag.sales]),
      [
        ['Gift', 1],
        ['Jewelry', 1],
      ]
    );
    assert.equal((await post(`/store/tags/${jewlery!.id}`, { name: 'JEWELRY' })).status, 303);

    // Delete asks first, names the count, then removes the tag only.
    const confirm = await app.get(`/store/tags/${gift!.id}/delete`, session);
    assert.match(await confirm.text(), /removed from 1 sale\./);
    assert.equal((await post(`/store/tags/${gift!.id}/delete`, {})).status, 303);
    assert.deepEqual(
      (await repo.shopTags(scope)).map((tag) => tag.label),
      ['JEWELRY']
    );
    const page = await (await app.get('/store', session)).text();
    assert.doesNotMatch(page, /Gift/);
    assert.match(page, /value="JEWELRY"/);
    assert.equal((await app.get(`/store/tags/${randomUUID()}/delete`, session)).status, 303);
    assert.equal((await post('/store/tags/not-an-id', { name: 'x' })).status, 303);
  }
);

test.skipIf(!testDatabaseUrl)(
  'tags are read-only while the shop is inactive and need membership',
  async (t) => {
    const { app, session, shop, repo } = await setup(t);
    const scope = { account: (await repo.account(issuer, 'founder')) as string, shopId: shop.id };
    await app.post('/store/tags', { shop: shop.id, name: 'Gift' }, session);
    await app.post('/store/status', { shop: shop.id, active: 'no' }, session);

    const page = await (await app.get('/store', session)).text();
    assert.match(page, /Reactivate this shop to change its tags/);
    assert.doesNotMatch(page, /action="\/store\/tags"/);
    assert.equal(
      (await app.post('/store/tags', { shop: shop.id, name: 'More' }, session)).status,
      409
    );
    assert.deepEqual(
      (await repo.shopTags(scope)).map((tag) => tag.label),
      ['Gift']
    );

    const stranger = await app.signIn('stranger');
    const refused = await app.post('/store/tags', { shop: shop.id, name: 'Mine' }, stranger);
    assert.notEqual(refused.status, 303);
    assert.deepEqual(
      (await repo.shopTags(scope)).map((tag) => tag.label),
      ['Gift']
    );
  }
);

test.skipIf(!testDatabaseUrl)('the Tags section fits 320 px at Extra large text', async (t) => {
  const repo = new PosRepository(await testDatabase(t as never));
  const app = await httpApp(t, repo, '/mock-google', true);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
    await context.addCookies([{ name: 'pos_text_size', value: 'larger', url: app.origin }]);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.goto(app.origin);
    await page.getByRole('link', { name: 'Continue with Google' }).click();
    await page.getByLabel('Store name').fill('Tanjong Supply');
    await page.getByLabel('Name shown to payers').fill('Recipient name');
    await page.getByLabel('PayNow UEN or Singapore mobile number').fill('91234567');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Save store' }).click();
    await page.goto(`${app.origin}/store`);
    const long = 'A very long tag name that wraps';
    await page.getByLabel('New tag').fill(long.slice(0, 40));
    await page.getByRole('button', { name: 'Add tag' }).click();
    await page.getByLabel(`Rename ${long.slice(0, 40)}`).waitFor();
    const width = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      view: window.innerWidth,
    }));
    assert.ok(width.scroll <= width.view, JSON.stringify(width));
  } finally {
    await browser.close();
  }
});
