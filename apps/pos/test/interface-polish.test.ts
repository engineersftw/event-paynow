import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { renderQrSvg } from '@engineersftw/sg-payment-qr';
import { chromium } from 'playwright';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { stylesheet } from '../src/view';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

test('the stylesheet uses three weights and a 2 px spacing grid', () => {
  const rules = stylesheet.replace(/@font-face\{[^}]*\}/g, '');
  const weights = new Set([...rules.matchAll(/font-weight:(\d+)/g)].map((m) => m[1]));
  assert.deepEqual(
    [...weights].filter((w) => !['400', '500', '600'].includes(w!)),
    []
  );
  const offGrid: string[] = [];
  for (const [, property, value] of stylesheet.matchAll(
    /((?:margin|padding)[a-z-]*|gap|row-gap|column-gap):([^;}]*)/g
  )) {
    for (const [, amount] of value!.matchAll(/(-?\d*\.?\d+)rem/g)) {
      if (Math.abs(Number(amount) * 8 - Math.round(Number(amount) * 8)) > 1e-9) {
        offGrid.push(`${property}:${amount}rem`);
      }
    }
  }
  assert.deepEqual(offGrid, []);
  const radii = new Set(
    [...stylesheet.matchAll(/border-radius:([^;}]*)/g)].flatMap((m) =>
      [...m[1]!.matchAll(/(\d*\.?\d+)rem/g)].map((r) => r[1])
    )
  );
  assert.deepEqual(
    [...radii].filter((r) => !['.5', '.75', '1', '1.5'].includes(r!)),
    []
  );
});

test.skipIf(!testDatabaseUrl)(
  'the font comes from the POS and the sample QR pays nobody',
  async (t) => {
    const app = await httpApp(t, new PosRepository(await testDatabase(t)));
    const landing = await app.get('/');
    assert.match(landing.headers.get('content-security-policy') ?? '', /font-src 'self'/);
    const html = await landing.text();
    assert.match(html, /class="landing-sample" role="img" aria-label="Sample payment"/);
    assert.ok(html.includes(renderQrSvg('PayNow POS sample. This QR does not start a payment.')));
    const css = await (await app.get(html.match(/href="(\/style\.[0-9a-f]+\.css)"/)![1]!)).text();
    const fontPath = css.match(/url\((\/assets\/geist-latin\.[0-9a-f]+\.woff2)\)/)?.[1];
    assert.ok(fontPath);
    const font = await app.get(fontPath);
    assert.equal(font.status, 200);
    assert.equal(font.headers.get('content-type'), 'font/woff2');
    assert.match(font.headers.get('cache-control') ?? '', /max-age=31536000, immutable/);
    assert.ok((await font.arrayBuffer()).byteLength > 10_000);
  }
);

test.skipIf(!testDatabaseUrl)(
  'Reports fits at 1280 px and the interface loads Geist',
  async (t) => {
    const repo = new PosRepository(await testDatabase(t));
    const app = await httpApp(t, repo, undefined, true);
    const session = await app.signIn('founder');
    await app.post(
      '/shops/new',
      { name: 'Tea', proxy: '91234567', registered: 'yes', recipient: 'Recipient' },
      session
    );
    const shop = (await repo.shops(await repo.account('https://identity.example', 'founder')))[0]!;
    await app.post(
      '/payments',
      {
        shop: shop.id,
        submission: randomUUID(),
        amount: '5.00',
        description: 'Oolong',
        tags: 'Dine-in',
      },
      session
    );
    const [name, value] = session.split('=') as [string, string];
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await context.addCookies([{ name, value, url: app.origin }]);
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      await page.goto(`${app.origin}/reports?shop=${shop.id}`);
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.evaluate(() => document.fonts.check('16px Geist')), true);
      const table = await page.evaluate(() => {
        const element = document.querySelector('.report-table')!;
        return { scroll: element.scrollWidth, client: element.clientWidth };
      });
      assert.equal(table.scroll, table.client);
      const nav = await page.evaluate(() => {
        const link = document.querySelector(
          '.account-nav a:not(.active-shop):not([aria-current])'
        )!;
        return getComputedStyle(link).textDecorationLine;
      });
      assert.equal(nav, 'none');
    } finally {
      await browser.close();
    }
  }
);
