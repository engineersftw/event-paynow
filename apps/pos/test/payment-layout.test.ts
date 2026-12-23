import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jsQR from 'jsqr';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { stylesheet } from '../src/view';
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

  const cashPath = (
    await open({ description: 'Tip', payment_method: 'cash' }, '/payments/checkout')
  ).path;
  const cash = await get(cashPath);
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
      const qrSvg = page.locator('.payment-qr svg');
      const qrDimensions = await qrSvg.boundingBox();
      assert.ok(qrDimensions && Math.abs(qrDimensions.width - qrDimensions.height) < 1);
      assert.equal(await qrSvg.locator('path[fill="rgb(148,28,128)"]').count(), 1);
      const { data, width, height } = PNG.sync.read(await qrSvg.screenshot());
      const decoded = jsQR(Uint8ClampedArray.from(data), width, height)?.data;
      assert.ok(decoded);
      assert.ok(decoded.includes('540519.00'));
      assert.ok(decoded.includes(pending.path.split('/').at(-1)!));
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
    for (const path of [cashPath, received.path, voided.path]) {
      await page.goto(app.origin + path);
      assert.equal(await page.locator('.payment-qr svg').count(), 0);
    }
  } finally {
    await browser.close();
  }
});

async function setUp(t: Parameters<typeof httpApp>[0]) {
  const pool = await testDatabase(t as never);
  const repo = new PosRepository(pool);
  const app = await httpApp(t, repo, undefined, true);
  const session = await app.signIn('owner');
  assert.equal(
    (
      await app.post(
        '/shops/new',
        { name: 'North counter', proxy: '91234567', registered: 'yes', recipient: 'North Ltd' },
        session
      )
    ).status,
    303
  );
  const shop = (await pool.query('SELECT id FROM stores')).rows[0].id as string;
  const sell = async (extra: Record<string, string> = {}, route = '/payments') =>
    (
      await app.post(
        route,
        { shop, submission: randomUUID(), amount: '19.00', description: 'Bracelet', ...extra },
        session
      )
    ).headers.get('location')!;
  return { ...app, pool, shop, session, sell };
}

test.skipIf(!testDatabaseUrl)(
  'one edit form, with the actions at the end of the card',
  async (t) => {
    const app = await setUp(t);
    const get = async (path: string) => (await app.get(path, app.session)).text();

    // Pending PayNow: one form with amount, description and tags; links come last.
    const pending = await app.sell({ description: 'Earring', tags: 'Jewelry' });
    const html = await get(pending);
    assert.equal(html.split('class="payment-edit"').length - 1, 1);
    assert.doesNotMatch(html, /Edit amount|Save amount/);
    assert.equal(html.split(`<form method="post" action="${pending}/details">`).length - 1, 1);
    const form = html.slice(html.indexOf(`action="${pending}/details"`));
    order(form, ['name="amount"', 'name="description"', 'name="tags"', 'Save details']);
    order(html, [
      'class="payment-meta"',
      'class="payment-edit"',
      'class="payment-links"',
      'Back to checkout',
      'Void payment',
    ]);
    assert.ok(
      html.indexOf('</section>') > html.indexOf('Void payment'),
      'links are inside the card'
    );
    assert.doesNotMatch(html.slice(html.indexOf('Void payment')), /payment-edit|<form/);

    // Received and cash payments have no amount field and keep the New sale button last.
    const received = await app.sell();
    await app.post(`${received}/receive`, { shop: app.shop, revision: '0' }, app.session);
    const cash = await app.sell({ payment_method: 'cash' }, '/payments/checkout');
    for (const path of [received, cash]) {
      const page = await get(path);
      assert.doesNotMatch(page, /name="amount"/, path);
      order(page, ['class="payment-meta"', 'class="payment-edit"', 'New sale']);
      assert.equal(page.split('class="payment-edit"').length - 1, 1, path);
    }
  }
);

test.skipIf(!testDatabaseUrl)(
  'the single form saves amount and details together or not at all',
  async (t) => {
    const app = await setUp(t);
    const path = await app.sell({ description: 'Earring', tags: 'Jewelry' });
    const reference = path.split('/').at(-1)!;
    const row = async () =>
      (
        await app.pool.query(
          'SELECT amount_cents, original_amount_cents, description, revision, status FROM payments WHERE reference = $1',
          [reference]
        )
      ).rows[0];
    const post = (body: Record<string, string>) =>
      app.post(`${path}/details`, { shop: app.shop, ...body }, app.session);
    assert.equal((await row()).revision, 0);

    // Amount, description and tags change in one save.
    const saved = await post({ revision: '0', amount: '5.00', description: 'Ring', tags: 'Gift' });
    assert.equal(saved.status, 303);
    const after = await row();
    assert.equal(after.amount_cents, 500);
    assert.equal(after.original_amount_cents, 1900);
    assert.equal(after.description, 'Ring');
    const page = await (await app.get(path, app.session)).text();
    assert.match(page, /payment-tag">Gift/);
    assert.doesNotMatch(page, /payment-tag">Jewelry/);
    assert.match(page, /Amount updated/);

    // An invalid amount changes nothing and keeps what was typed.
    const before = await row();
    const bad = await post({
      revision: String(before.revision),
      amount: 'abc',
      description: 'Nope',
      tags: 'X',
    });
    assert.equal(bad.status, 422);
    const badHtml = await bad.text();
    assert.match(badHtml, /value="abc"/);
    assert.match(badHtml, /value="Nope"/);
    assert.deepEqual(await row(), before);

    // A stale revision is refused for both parts.
    const stale = await post({ revision: '0', amount: '9.00', description: 'Stale', tags: '' });
    assert.equal(stale.status, 409);
    assert.deepEqual(await row(), before);

    // Saving without a change to the amount keeps the QR amount and original amount.
    const same = await post({
      revision: String(before.revision),
      amount: '5.00',
      description: 'Ring 2',
      tags: 'Gift',
    });
    assert.equal(same.status, 303);
    const unchanged = await row();
    assert.equal(unchanged.amount_cents, 500);
    assert.equal(unchanged.original_amount_cents, 1900);
    assert.equal(unchanged.description, 'Ring 2');

    // An amount sent for a payment that is no longer pending is refused.
    await app.post(
      `${path}/receive`,
      { shop: app.shop, revision: String(unchanged.revision) },
      app.session
    );
    const received = await row();
    assert.equal(received.status, 'received');
    const late = await post({
      revision: String(received.revision),
      amount: '1.00',
      description: 'Late',
      tags: '',
    });
    assert.equal(late.status, 409);
    assert.deepEqual(await row(), received);
    // Details alone still save on a confirmed payment.
    const detailsOnly = await post({
      revision: String(received.revision),
      description: 'Paid',
      tags: 'Gift',
    });
    assert.equal(detailsOnly.status, 303);
    assert.equal((await row()).description, 'Paid');
    assert.equal((await row()).amount_cents, 500);
  }
);

test('a heading focused by script shows no focus ring', async () => {
  // Safari draws a ring on headings that script focuses (tabindex -1); Chromium does not, so
  // the rule itself is what we can check.
  assert.match(stylesheet, /\[tabindex='-1'\]:focus\{outline:none\}/);
});
