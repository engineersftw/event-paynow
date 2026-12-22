import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { expect, type TestContext, test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

async function setUp(t: TestContext) {
  const pool = await testDatabase(t);
  const repo = new PosRepository(pool);
  const app = await httpApp(t, repo, undefined, true);
  const session = await app.signIn('tag-owner');
  const account = await repo.account('https://identity.example', 'tag-owner');
  const shop = await repo.createShop(account, {
    display_name: 'Tag shop',
    proxy_type: 'mobile',
    proxy_value: '+6591234567',
    recipient_name: 'Tag shop',
  });
  expect((await app.post('/shops/select', { shop: shop.id }, session)).status).toBe(303);
  return { app, pool, repo, session, shop, account };
}

test.skipIf(!testDatabaseUrl)('tags and payment save and retry together', async (t) => {
  const { app, pool, session, shop } = await setUp(t);
  const input = {
    shop: shop.id,
    amount: '12.50',
    payment_method: 'paynow',
    description: 'Original',
    submission: randomUUID(),
  };
  const send = (tags: string, extra = {}) =>
    app.post('/payments/checkout', { ...input, tags, ...extra }, session);
  expect((await send('x'.repeat(41))).status).toBe(422);
  expect((await send(Array.from({ length: 11 }, (_, n) => `tag ${n}`).join('\n'))).status).toBe(
    422
  );
  expect((await send('Valid', { shop: randomUUID() })).status).toBe(409);
  expect((await pool.query('SELECT * FROM shop_tags')).rowCount).toBe(0);
  await pool.query("ALTER TABLE shop_tags ADD CHECK (key <> 'reject')");
  expect((await send('Valid\nReject')).status).toBe(503);
  expect((await pool.query('SELECT * FROM payments')).rowCount).toBe(0);
  expect((await pool.query('SELECT * FROM shop_tags')).rowCount).toBe(0);
  const payment = await send('Lunch\n 飲料 \nlunch');
  expect(payment.status).toBe(303);
  const path = payment.headers.get('location')!;
  expect((await send('飲料\n LUNCH ')).headers.get('location')).toBe(path);
  expect((await send('New tag')).status).toBe(409);
  expect((await pool.query('SELECT reference FROM payments')).rowCount).toBe(1);
  expect((await pool.query('SELECT tag_id FROM payment_tags')).rowCount).toBe(2);
  expect((await pool.query('SELECT label FROM shop_tags ORDER BY key COLLATE "C"')).rows).toEqual([
    { label: 'Lunch' },
    { label: '飲料' },
  ]);
  const peer = await app.signIn('tag-peer');
  const peerAccount = (await pool.query("SELECT id FROM accounts WHERE subject = 'tag-peer'"))
    .rows[0].id;
  await pool.query('INSERT INTO shop_members (shop_id, account_id) VALUES ($1, $2)', [
    shop.id,
    peerAccount,
  ]);
  await app.post('/shops/select', { shop: shop.id }, peer);
  const cash = { ...input, payment_method: 'cash' };
  const concurrent = await Promise.all(
    ['Coffee', ' COFFEE '].map((tags, index) =>
      app.post(
        '/payments/checkout',
        { ...cash, tags, submission: randomUUID() },
        index ? peer : session
      )
    )
  );
  expect(concurrent.map((response) => response.status)).toEqual([303, 303]);
  expect((await pool.query("SELECT id FROM shop_tags WHERE key = 'coffee'")).rowCount).toBe(1);
});

test.skipIf(!testDatabaseUrl)(
  'details can change after confirmation without changing the original sale',
  async (t) => {
    const { app, pool, session, shop } = await setUp(t);
    const form = {
      shop: shop.id,
      amount: '12.50',
      payment_method: 'paynow',
      description: 'Original',
      submission: randomUUID(),
      tags: 'Lunch\nTea',
    };
    const create = await app.post('/payments/checkout', form, session);
    const path = create.headers.get('location')!;
    const getPayment = async () => (await pool.query('SELECT * FROM payments')).rows[0];
    const original = await getPayment();
    const edit = (revision: string, description: string, tags: string) =>
      app.post(`${path}/details`, { shop: shop.id, revision, description, tags }, session);
    expect((await edit('0', 'Corrected', 'Evening')).status).toBe(303);
    expect((await getPayment()).payload).toBe(original.payload);
    expect((await edit('0', 'Stale', 'Stale tag')).status).toBe(409);
    expect(
      (await app.post(`${path}/receive`, { shop: shop.id, revision: '1' }, session)).status
    ).toBe(303);
    const confirmed = await getPayment();
    expect((await edit('2', '', '')).status).toBe(303);
    expect(await getPayment()).toEqual({ ...confirmed, revision: 3, description: null });
    expect((await pool.query('SELECT 1 FROM payment_tags')).rowCount).toBe(0);

    expect((await app.post('/payments/checkout', form, session)).headers.get('location')).toBe(
      path
    );
    expect(
      (await app.post('/payments/checkout', { ...form, description: 'Corrected' }, session)).status
    ).toBe(409);
    expect(await getPayment()).toEqual({ ...confirmed, revision: 3, description: null });

    const unaffiliated = await app.signIn('not-a-member');
    expect(
      (
        await app.post(
          `${path}/details`,
          { shop: shop.id, revision: '3', tags: 'Unknown' },
          unaffiliated
        )
      ).status
    ).toBe(409);
    await app.post('/store/status', { shop: shop.id, active: 'no' }, session);
    expect((await edit('3', 'Inactive', 'Inactive tag')).status).toBe(409);
    await app.post('/store/status', { shop: shop.id, active: 'yes' }, session);

    const pending = await app.post(
      '/payments/checkout',
      { ...form, submission: randomUUID() },
      session
    );
    const pendingPath = pending.headers.get('location')!;
    await app.post(`${pendingPath}/void`, { shop: shop.id, revision: '0' }, session);
    expect(
      (
        await app.post(
          `${pendingPath}/details`,
          { shop: shop.id, revision: '1', tags: 'Voided tag' },
          session
        )
      ).status
    ).toBe(409);
    expect(
      (
        await pool.query(
          "SELECT label FROM shop_tags WHERE label LIKE '% tag' OR label = 'Unknown'"
        )
      ).rowCount
    ).toBe(0);
  }
);

test.skipIf(!testDatabaseUrl)(
  'tag picker suggests on focus and typing, preserves drafts, and supports native forms',
  async (t) => {
    const { app, pool, repo, session, shop, account } = await setUp(t);
    const otherShop = await repo.createShop(account, {
      display_name: 'Other shop',
      proxy_type: 'mobile',
      proxy_value: '+6591234567',
    });
    await pool.query('INSERT INTO shop_tags VALUES ($1, $2, $3, $4), ($5, $6, $7, $8)', [
      shop.id,
      randomUUID(),
      'tea',
      'Tea',
      otherShop.id,
      randomUUID(),
      'secret',
      'Secret',
    ]);
    const response = await app.get(`/payment-tags?shop=${otherShop.id}&q=`, session);
    expect(response.status).toBe(404);
    expect(
      (await app.get(`/payment-tags?shop=${shop.id}&q=`, session)).headers.get('cache-control')
    ).toBe('no-store');
    const browser = await chromium.launch();
    t.onTestFinished(() => browser.close());
    const page = await browser.newPage({ hasTouch: true, viewport: { width: 320, height: 680 } });
    page.setDefaultTimeout(4000);
    await page
      .context()
      .addCookies([{ name: 'pos_session', value: session.split('=')[1]!, url: app.origin }]);
    await page.goto(app.origin);
    await page.locator('.tag-picker summary').tap();
    const input = page.getByRole('textbox', { name: 'Find or create a tag' });
    await input.focus();
    const choices = page.locator('#tag-choices');
    await choices.getByRole('button', { name: 'Tea', exact: true }).waitFor();
    expect(await choices.getByText('Secret').count()).toBe(0);
    await input.fill('te');
    await choices.getByRole('button', { name: 'Tea', exact: true }).waitFor();
    await input.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Remove Tea' }).waitFor();
    await input.fill('Evening');
    await choices.getByRole('button', { name: 'Create “Evening”' }).tap();
    await page.getByRole('button', { name: 'Remove Evening' }).waitFor();
    expect((await pool.query("SELECT 1 FROM shop_tags WHERE key = 'evening'")).rowCount).toBe(0);
    await page.locator('#amount').fill('bad');
    await page.locator('label[for=method-cash]').tap();
    await page.locator('.checkout .primary').tap();
    await page.locator('.checkout [role=alert]').waitFor();
    await page.getByRole('button', { name: 'Remove Tea' }).tap();
    await page.getByRole('button', { name: 'Remove Evening' }).waitFor();
    expect(await page.locator('#method-cash').isChecked()).toBe(true);
    await page.locator('#amount').fill('2.00');
    await page.locator('.checkout .primary').tap();
    await page.locator('.payment .payment-tag').getByText('Evening', { exact: true }).waitFor();
    await page.getByText('Edit details', { exact: true }).tap();
    await page.locator('#edit-description').fill('Edited after cash');
    await page.getByRole('button', { name: 'Remove Evening' }).tap();
    await page.getByRole('button', { name: 'Save details' }).tap();
    await page.locator('.payment .description').filter({ hasText: 'Edited after cash' }).waitFor();
    expect(await page.locator('.payment-tag').count()).toBe(0);

    const native = await browser.newPage({ javaScriptEnabled: false });
    native.setDefaultTimeout(4000);
    await native
      .context()
      .addCookies([{ name: 'pos_session', value: session.split('=')[1]!, url: app.origin }]);
    await native.goto(app.origin);
    await native.locator('.tag-picker summary').click();
    await native.locator('#payment-tags').fill('Manual\nTea');
    await native.locator('#amount').fill('1.20');
    await native.locator('.checkout .primary').click();
    await native.locator('.payment-tag').getByText('Manual', { exact: true }).waitFor();
  }
);

test.skipIf(!testDatabaseUrl)(
  'tag filters page and export the same distinct sales without changing totals',
  async (t) => {
    const { app, pool, repo, session, shop, account } = await setUp(t);
    const scope = { account, shopId: shop.id };
    const label = '飲料, "tea"';
    const tagged = [];
    for (let index = 0; index < 26; index++) {
      const sale = await repo.issue(scope, randomUUID(), 100, 'Tagged', 'cash', [
        { label, key: label },
        { label: '=Promo', key: '=promo' },
      ]);
      tagged.push(sale!.reference);
    }
    await repo.issue(scope, randomUUID(), 250, 'Untagged', 'cash');
    const tags: string[] = (await pool.query('SELECT id FROM shop_tags ORDER BY key')).rows.map(
      (row) => row.id
    );
    const params = new URLSearchParams({
      shop: shop.id,
      size: '25',
      status: 'confirmed',
      sort: 'reference',
      direction: 'asc',
    });
    for (const tag of tags) params.append('tag', tag);
    const reportPath = `/reports?${params}`;
    const first = await (await app.get(reportPath, session)).text();
    const second = await (await app.get(`${reportPath}&page=2`, session)).text();
    expect(first.match(/href="\/payments\/[A-Z2-7]{10}"/g)).toHaveLength(25);
    expect(second.match(/href="\/payments\/[A-Z2-7]{10}"/g)).toHaveLength(1);
    for (const tag of tags) expect(first).toContain(`name="tag" value="${tag}" checked`);
    expect(first).toContain('SGD 28.50');
    expect(second).toContain('SGD 28.50');
    expect(first).not.toContain('Untagged');
    const language = await app.post(
      '/language',
      { locale: 'zh-Hans-SG', returnTo: reportPath },
      session
    );
    expect(
      new URL(app.origin + language.headers.get('location')).searchParams.getAll('tag')
    ).toEqual(tags);

    const csv = await (
      await app.get(`${reportPath.replace('/reports?', '/reports.csv?')}&page=2`, session)
    ).text();
    const [header, ...rows] = csv.trimEnd().split('\r\n');
    expect(header).toMatch(/payment_method,tags$/);
    expect(rows).toHaveLength(26);
    expect(rows.map((row) => row.split(',')[0])).toEqual(tagged.sort());
    const encoded = JSON.stringify(['=Promo', label]).replaceAll('"', '""');
    expect(rows[0]).toContain(`,cash,"${encoded}"`);
    const pageTwo = `${reportPath}&page=2`;
    const malay = `${session}; pos_locale=ms-SG`;
    const tamil = `${session}; pos_locale=ta-SG`;
    const switchToTamil = await app.post(
      '/language',
      { locale: 'ta-SG', returnTo: pageTwo },
      malay
    );
    const redirected = new URL(switchToTamil.headers.get('location')!, app.origin);
    const original = new URL(pageTwo, app.origin);
    expect(redirected.pathname).toBe(original.pathname);
    for (const key of new Set(original.searchParams.keys())) {
      expect(redirected.searchParams.getAll(key)).toEqual(original.searchParams.getAll(key));
    }
    expect(redirected.searchParams.get('from')).toBe(redirected.searchParams.get('to'));
    for (const [locale, cookie, pageLabel] of [
      ['ms-SG', malay, 'Halaman 2 daripada 2'],
      ['ta-SG', tamil, '2 பக்கங்களில் 2'],
    ] as const) {
      const report = await (await app.get(pageTwo, cookie)).text();
      expect(report).toContain(pageLabel);
      expect(report).toContain('SGD 28.50');
      expect(report).toContain('飲料, &quot;tea&quot;');
      expect(report.match(/href="\/payments\/[A-Z2-7]{10}"/g)).toEqual(
        second.match(/href="\/payments\/[A-Z2-7]{10}"/g)
      );
      for (const tag of tags) expect(report).toContain(`name="tag" value="${tag}" checked`);
      const date = new Date(report.match(/<time datetime="([^"]+)"/)?.[1] ?? '');
      expect(report).toContain(
        new Intl.DateTimeFormat(locale, {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'Asia/Singapore',
        }).format(date)
      );
      expect(
        await (await app.get(pageTwo.replace('/reports?', '/reports.csv?'), cookie)).text()
      ).toBe(csv);
    }
    const noTag = await (await app.get(`/reports.csv?shop=${shop.id}`, session)).text();
    expect(noTag).toContain('Untagged');
    expect(noTag).toMatch(/,cash,\r\n/);
  }
);
