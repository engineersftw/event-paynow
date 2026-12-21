import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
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

const order = (html: string, markers: string[]) => {
  const at = markers.map((marker) => html.indexOf(marker));
  assert.ok(
    at.every((index) => index >= 0),
    `missing marker in ${JSON.stringify(at)}`
  );
  assert.deepEqual(
    at,
    [...at].sort((a, b) => a - b),
    markers.join(' < ')
  );
};

test.skipIf(!testDatabaseUrl)('payment page leads with amount and description', async (t) => {
  const pool = await testDatabase(t);
  const repo = new PosRepository(pool);
  const app = await httpApp(t, repo, undefined, true);
  const session = await app.signIn('owner');
  await app.post('/shops/new', store, session);
  const shop = (await repo.shops(await repo.account('https://identity.example', 'owner')))[0]!;
  const open = async (form: Record<string, string>, route = '/payments') => {
    const sale = await app.post(
      route,
      { shop: shop.id, submission: randomUUID(), amount: '19.00', ...form },
      session
    );
    return { path: sale.headers.get('location')!, html: '' };
  };
  const get = async (path: string) => (await app.get(path, session)).text();

  const pending = await open({ description: 'Bracelet' });
  const html = await get(pending.path);
  order(html, [
    'class="store-name"',
    'class="total"',
    'class="description"',
    'class="payment-qr"',
    `action="${pending.path}/receive"`,
    'class="payment-meta"',
    'class="payment-edit"',
  ]);
  assert.match(
    html.slice(html.indexOf('class="payment-meta"')),
    /badge pending[\s\S]*PayNow[\s\S]*Reference/
  );

  // Tags sit below the reference number, inside the details group, not under the description.
  const tagged = await get((await open({ description: 'Earring', tags: 'Jewelry\nGift' })).path);
  order(tagged, [
    'class="description"',
    'class="payment-qr"',
    'class="payment-meta"',
    'Reference',
    'class="payment-tags"',
    'class="payment-edit"',
  ]);
  assert.match(
    tagged.slice(tagged.indexOf('class="payment-meta"')),
    /Reference[\s\S]*payment-tag">Gift[\s\S]*payment-tag">Jewelry/
  );
  assert.equal(tagged.split('class="payment-tags"').length - 1, 1);
  const tagless = await get((await open({ description: 'Plain' })).path);
  assert.doesNotMatch(tagless, /class="payment-tags"/);

  const bare = await get((await open({})).path);
  assert.doesNotMatch(bare, /class="description"/);
  order(bare, ['class="total"', 'class="payment-qr"', 'class="payment-meta"']);

  const cash = await get(
    (await open({ description: 'Tip', payment_method: 'cash' }, '/payments/checkout')).path
  );
  order(cash, ['class="total"', 'class="description"', 'class="payment-meta"', 'New sale']);
  assert.doesNotMatch(cash, /payment-qr/);

  const received = await open({ description: 'Tea' });
  await app.post(`${received.path}/receive`, { shop: shop.id, revision: '0' }, session);
  const done = await get(received.path);
  order(done, ['class="total"', 'class="description"', 'class="payment-meta"']);
  assert.match(done, /badge received/);

  const voided = await open({ description: 'Oops' });
  await app.post(`${voided.path}/void`, { shop: shop.id, revision: '0' }, session);
  order(await get(voided.path), [
    'class="total"',
    'class="description"',
    'class="payment-meta"',
    'badge voided',
  ]);

  const frozen = await open({ description: 'Later' });
  await app.post('/store/status', { shop: shop.id, active: 'no' }, session);
  const inactive = await get(frozen.path);
  order(inactive, ['class="total"', 'class="description"', 'class="payment-meta"']);
  assert.doesNotMatch(inactive, /payment-qr/);
  await app.post('/store/status', { shop: shop.id, active: 'yes' }, session);

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 650 } });
    for (const locale of ['en-SG', 'zh-Hans-SG']) {
      await page.context().addCookies([
        { name: 'pos_session', value: session.slice('pos_session='.length), url: app.origin },
        { name: 'pos_text_size', value: 'larger', url: app.origin },
        { name: 'pos_locale', value: locale, url: app.origin },
      ]);
      await page.goto(app.origin + pending.path);
      assert.ok(
        (await page.evaluate(() => document.documentElement.scrollWidth)) <= 320,
        `${locale} scrolls sideways`
      );
      const box = await page.locator('.total').boundingBox();
      assert.ok(box && box.y + box.height < 650, `${locale} amount below the fold`);
      const qr = await page.locator('.payment-qr').boundingBox();
      const meta = await page.locator('.payment-meta').boundingBox();
      assert.ok(qr && meta && meta.y > qr.y + qr.height, `${locale} details not below the QR`);
      for (const name of ['receive', 'void'] as const) {
        assert.equal(
          await page
            .locator(name === 'receive' ? 'form[action$="/receive"] button' : 'a[href$="/void"]')
            .count(),
          1
        );
      }
    }
  } finally {
    await browser.close();
  }
});
