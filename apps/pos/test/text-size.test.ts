import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp, responseCookie } from './http';

test.skipIf(!testDatabaseUrl)(
  'the text size is a remembered browser setting with a safe return path',
  async (t) => {
    const repo = new PosRepository(await testDatabase(t));
    const app = await httpApp(t, repo);
    const html = async (cookie?: string, path = '/') => (await app.get(path, cookie)).text();

    const standard = await html();
    assert.doesNotMatch(standard, /data-text=/);
    assert.match(standard, /<form class="language-switch" method="post" action="\/text-size"/);
    assert.match(standard, /aria-label="Text size: Standard"/);
    assert.match(standard, /name="size" value="standard" aria-pressed="true">Standard</);

    const large = await app.post('/text-size', { size: 'large', returnTo: '/' });
    assert.equal(large.status, 303);
    assert.equal(large.headers.get('location'), '/');
    const largeCookie = responseCookie(large, 'pos_text_size');
    assert.equal(largeCookie, 'pos_text_size=large');
    assert.match(
      large.headers.get('set-cookie') ?? '',
      /Max-Age=31536000.*HttpOnly.*SameSite=Lax/i
    );
    const bigPage = await html(largeCookie);
    assert.match(bigPage, /<html lang="en-SG" data-text="large">/);
    assert.match(bigPage, /value="large" aria-pressed="true">Large</);

    const larger = responseCookie(
      await app.post('/text-size', { size: 'larger' }),
      'pos_text_size'
    );
    assert.match(await html(larger), /data-text="larger"/);

    // Unsupported values, bad cookies and cross-origin posts change nothing.
    assert.equal(
      (await app.post('/text-size', { size: 'huge' }, largeCookie)).headers.get('set-cookie'),
      null
    );
    assert.doesNotMatch(await html('pos_text_size=huge'), /data-text=/);
    const crossOrigin = await app.post(
      '/text-size',
      { size: 'large' },
      undefined,
      'https://other.example'
    );
    assert.equal(crossOrigin.status, 403);
    assert.equal(crossOrigin.headers.get('set-cookie'), null);
    const unsafe = await app.post(
      '/text-size',
      { size: 'large', returnTo: 'https://other.example' },
      undefined
    );
    assert.equal(unsafe.headers.get('location'), '/');

    // Standard clears the cookie.
    const cleared = await app.post('/text-size', { size: 'standard' }, largeCookie);
    assert.match(cleared.headers.get('set-cookie') ?? '', /pos_text_size=;/);

    // The choice survives sign-in and sign-out, and shows on the Chinese page and the sign-in page.
    const session = await app.signIn('owner');
    const withSize = `${session}; ${largeCookie}`;
    assert.match(await html(withSize, '/store'), /data-text="large"/);
    await app.post('/auth/sign-out', {}, withSize);
    assert.match(await html(largeCookie), /data-text="large"/);
    const chinese = await html(`${largeCookie}; pos_locale=zh-Hans-SG`);
    assert.match(chinese, /aria-label="文字大小: 大"/);
    assert.match(chinese, /value="larger" aria-pressed="false">特大</);
  }
);

test.skipIf(!testDatabaseUrl)(
  'every size keeps pages usable at 320 px and the QR at its size',
  async (t) => {
    const repo = new PosRepository(await testDatabase(t));
    const app = await httpApp(t, repo, '/mock-google', true);
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      await page.goto(app.origin);
      await page.getByRole('link', { name: 'Continue with Google' }).click();
      await page.getByLabel('Store name').fill('Tanjong Supply');
      await page.getByLabel('Name shown to payers').fill('Recipient name');
      await page.getByLabel('PayNow UEN or Singapore mobile number').fill('91234567');
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Save store' }).click();
      await page.getByLabel('Amount', { exact: true }).fill('12.50');
      await page.getByRole('button', { name: 'Generate PayNow QR' }).click();
      await page.getByRole('heading', { name: 'SGD 12.50' }).waitFor();
      const payment = page.url();
      const shop = (
        await repo.shops(await repo.account('https://identity.example', 'counter-owner'))
      ).at(0);
      assert.ok(shop);
      const pages = ['/', '/store', `/reports?shop=${shop.id}`].map((path) => app.origin + path);
      pages.push(payment);
      const sizes: Record<string, number> = {};

      for (const size of ['standard', 'large', 'larger']) {
        await context.addCookies([{ name: 'pos_text_size', value: size, url: app.origin }]);
        const root = await (async () => {
          await page.goto(pages[0]!);
          return page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
        })();
        sizes[size] = Number.parseFloat(root);
        for (const path of pages) {
          await page.goto(path);
          const overflow = await page.evaluate(() => {
            const width = window.innerWidth;
            const wide = [...document.querySelectorAll('body *')]
              .filter((element) => element.getBoundingClientRect().right > width + 0.5)
              .slice(0, 3)
              .map((element) => `${element.tagName}.${element.className}`);
            return { scroll: document.documentElement.scrollWidth, width, wide };
          });
          assert.ok(
            overflow.scroll <= overflow.width,
            `${path} scrolls sideways at ${size}: ${JSON.stringify(overflow)}`
          );
          assert.ok(await page.locator('.text-size-menu summary').isVisible());
        }
        // The control opens and its choices are reachable.
        await page.locator('.text-size-menu summary').click();
        assert.ok(await page.getByRole('button', { name: 'Extra large' }).isVisible());
      }
      assert.equal(sizes.large, sizes.standard! * 1.25);
      assert.equal(sizes.larger, sizes.standard! * 1.5);

      // The signed-out sign-in page, in a browser with no session.
      const anonymous = await browser.newContext({ viewport: { width: 320, height: 640 } });
      await anonymous.addCookies([{ name: 'pos_text_size', value: 'larger', url: app.origin }]);
      const signIn = await anonymous.newPage();
      await signIn.goto(app.origin);
      assert.equal(await signIn.locator('html').getAttribute('data-text'), 'larger');
      assert.ok(
        await signIn.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
      );
      assert.ok(await signIn.getByRole('link', { name: 'Continue with Google' }).isVisible());

      // On a wider screen the QR is the same width at every size.
      await page.setViewportSize({ width: 800, height: 900 });
      const widths = new Set<number>();
      for (const size of ['standard', 'larger']) {
        await context.addCookies([{ name: 'pos_text_size', value: size, url: app.origin }]);
        await page.goto(payment);
        widths.add(Math.round((await page.locator('.payment-qr').boundingBox())!.width));
      }
      assert.equal(widths.size, 1);

      // The choice made through the control sticks after a reload.
      await context.clearCookies({ name: 'pos_text_size' });
      await page.goto(payment);
      await page.locator('.text-size-menu summary').click();
      await page.getByRole('button', { name: 'Large', exact: true }).click();
      // Let the form post and its redirect finish before reloading.
      await page.waitForFunction(() => document.documentElement.dataset.text === 'large');
      await page.reload();
      assert.equal(await page.locator('html').getAttribute('data-text'), 'large');
    } finally {
      await browser.close();
    }
  }
);
