import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium, type Page } from 'playwright';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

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

const cookies = (page: Page, origin: string, session: string, more: Record<string, string> = {}) =>
  page
    .context()
    .addCookies(
      Object.entries({ pos_session: session.slice('pos_session='.length), ...more }).map(
        ([name, value]) => ({ name, value, url: origin })
      )
    );

test.skipIf(!testDatabaseUrl)(
  'every payment status offers the header toggle, other pages do not',
  async (t) => {
    const app = await setUp(t);
    const get = (path: string) => app.get(path, app.session);
    const toggle = /id="checkout-header"[\s\S]*checkout-header-toggle/;

    const pending = await get(await app.sell());
    assert.match(await pending.text(), toggle);
    const policy = pending.headers.get('content-security-policy') ?? '';
    assert.match(policy, /img-src 'self' data:/);
    assert.match(policy, /script-src 'nonce-[^']+'/);
    assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval/);

    const received = await app.sell();
    await app.post(`${received}/receive`, { shop: app.shop, revision: '0' }, app.session);
    const voided = await app.sell();
    await app.post(`${voided}/void`, { shop: app.shop, revision: '0' }, app.session);
    const cash = await app.sell({ payment_method: 'cash' }, '/payments/checkout');
    const frozen = await app.sell();
    await app.post('/store/status', { shop: app.shop, active: 'no' }, app.session);
    for (const path of [received, voided, cash, frozen]) {
      const response = await get(path);
      assert.match(await response.text(), toggle, path);
      assert.match(response.headers.get('content-security-policy') ?? '', /script-src 'nonce-/);
    }
    await app.post('/store/status', { shop: app.shop, active: 'yes' }, app.session);

    // The payment page carries only the header script, not the calculator.
    assert.doesNotMatch(
      await (await get(await app.sell())).text(),
      /createSaleCalculator|sale-calculator/
    );

    for (const path of [`${await app.sell()}/void`, '/store', '/shops', '/profile', '/reports']) {
      const response = await get(path);
      const html = await response.text();
      assert.doesNotMatch(html, /id="checkout-header"/, path);
      assert.doesNotMatch(
        response.headers.get('content-security-policy') ?? '',
        /script-src/,
        path
      );
    }
    // A fresh nonce each time.
    const nonces = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const header = (await get(await app.sell())).headers.get('content-security-policy') ?? '';
      nonces.add(header.match(/'nonce-([^']+)'/)![1]!);
    }
    assert.equal(nonces.size, 3);
  }
);

test.skipIf(!testDatabaseUrl)(
  'checkout and the payment page share one header choice',
  async (t) => {
    const app = await setUp(t);
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1024, height: 700 } });
      page.setDefaultTimeout(5000);
      await cookies(page, app.origin, app.session);
      const open = () =>
        page.locator('#checkout-header').evaluate((el) => (el as HTMLDetailsElement).open);
      const toggle = page.locator('.checkout-header-toggle');

      await page.goto(app.origin);
      assert.equal(await open(), true);
      await toggle.click();
      await page.locator('#amount').fill('19.00');
      await page.locator('.checkout button.primary').click();
      await page.waitForURL(/\/payments\/[A-Z2-7]{10}$/);
      assert.equal(await open(), false, 'payment page opens collapsed');

      // A payment opened from Recent payments is collapsed too.
      await page.goto(app.origin);
      await page.locator('.recent a').first().click();
      await page.waitForURL(/\/payments\//);
      assert.equal(await open(), false);

      await toggle.click();
      assert.equal(await open(), true);
      await page.reload();
      assert.equal(await open(), true);
      await page.goto(app.origin);
      assert.equal(await open(), true, 'showing it on the payment page expands checkout');

      // Unavailable storage starts expanded and the toggle still works.
      const blocked = await browser.newPage({ viewport: { width: 1024, height: 700 } });
      await cookies(blocked, app.origin, app.session);
      await blocked.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new Error('blocked');
          },
        });
      });
      await blocked.goto(app.origin + (await app.sell()));
      assert.equal(
        await blocked.locator('#checkout-header').evaluate((el) => (el as HTMLDetailsElement).open),
        true
      );
      await blocked.locator('.checkout-header-toggle').click();
      assert.equal(
        await blocked.locator('#checkout-header').evaluate((el) => (el as HTMLDetailsElement).open),
        false
      );
    } finally {
      await browser.close();
    }
  }
);

test.skipIf(!testDatabaseUrl)('the payment page is compact and fits phones', async (t) => {
  const app = await setUp(t);
  const path = await app.sell();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 600 } });
    page.setDefaultTimeout(5000);
    await cookies(page, app.origin, app.session);
    await page.goto(app.origin + path);

    // Expanded: close to the header, 1 rem of block padding.
    const [header, card] = await Promise.all(
      ['header', '.payment'].map((selector) => page.locator(selector).boundingBox())
    );
    const gap = card!.y - header!.y - header!.height;
    assert.ok(gap >= 0 && gap <= 16, `gap ${gap}`);
    const padding = await page.locator('.payment').evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        top: parseFloat(style.paddingBlockStart),
        bottom: parseFloat(style.paddingBlockEnd),
        rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
      };
    });
    assert.equal(padding.top, padding.rem);
    assert.equal(padding.bottom, padding.rem);

    // A phone with the header collapsed shows the amount and the whole QR.
    await page.setViewportSize({ width: 390, height: 700 });
    await page.locator('.checkout-header-toggle').click();
    const total = (await page.locator('.total').boundingBox())!;
    const qr = (await page.locator('.payment-qr').boundingBox())!;
    assert.ok(total.y >= 0 && total.y + total.height <= 700, 'amount visible');
    assert.ok(qr.y + qr.height <= 700, `QR bottom ${qr.y + qr.height}`);

    // Narrow with large text, both languages and both header states.
    await page.setViewportSize({ width: 320, height: 650 });
    for (const locale of ['en-SG', 'zh-Hans-SG']) {
      await cookies(page, app.origin, app.session, { pos_locale: locale, pos_text_size: 'larger' });
      await page.goto(app.origin + path);
      for (const collapsed of [true, false]) {
        const isOpen = await page
          .locator('#checkout-header')
          .evaluate((el) => (el as HTMLDetailsElement).open);
        if (isOpen === collapsed) await page.locator('.checkout-header-toggle').click();
        assert.ok(
          (await page.evaluate(() => document.documentElement.scrollWidth)) <= 320,
          `${locale} collapsed=${collapsed} scrolls sideways`
        );
        if (collapsed) {
          const icon = (await page.locator('.checkout-header-toggle').boundingBox())!;
          assert.ok(icon.width >= 44 && icon.height >= 44);
          for (const selector of ['.payment .store-name', '.payment .total']) {
            const box = (await page.locator(selector).boundingBox())!;
            const overlaps =
              icon.x < box.x + box.width &&
              icon.x + icon.width > box.x &&
              icon.y < box.y + box.height &&
              icon.y + icon.height > box.y;
            assert.equal(overlaps, false, `${locale} icon overlaps ${selector}`);
          }
        }
        await page.locator('button.primary').scrollIntoViewIfNeeded();
        assert.ok(await page.locator('button.primary').isVisible());
      }
    }
  } finally {
    await browser.close();
  }
});
