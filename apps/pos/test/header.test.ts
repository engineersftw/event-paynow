import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { expect, test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

const store = { name: 'North counter', proxy: '91234567', registered: 'yes' };

test.skipIf(!testDatabaseUrl).for([false, true])(
  'uses the signed-in profile and localized fallback with shared shops set to %s',
  async (sharedShops, t) => {
    const pool = await testDatabase(t);
    const app = await httpApp(t, new PosRepository(pool), undefined, sharedShops);
    const first = await app.signIn('first');
    const second = await app.signIn('second');
    for (const session of [first, second]) {
      expect((await app.post(sharedShops ? '/shops/new' : '/store', store, session)).status).toBe(
        303
      );
    }
    await pool.query('UPDATE accounts SET name = $1 WHERE subject = $2', ['<First & Co>', 'first']);
    await pool.query("UPDATE accounts SET name = ' ' WHERE subject = 'second'");
    const header = async (session?: string) =>
      (await (await app.get('/', session)).text()).split('</header>')[0];
    const [firstHeader, secondHeader] = await Promise.all([header(first), header(second)]);
    expect(firstHeader).toContain(
      '<span class="account-name">&lt;First &amp; Co&gt;</span><form method="post" action="/auth/sign-out">'
    );
    expect(firstHeader).not.toContain('second@example.com');
    expect(secondHeader).toContain('<span class="account-name">second@example.com</span>');
    expect(secondHeader).not.toContain('&lt;First');
    await pool.query("UPDATE accounts SET email = NULL WHERE subject = 'second'");
    expect(await header(second)).toContain('<span class="account-name">Shopkeeper</span>');
    expect(await header(`${second}; pos_locale=zh-Hans-SG`)).toContain(
      '<span class="account-name">店铺成员</span>'
    );
    expect(await header()).not.toMatch(/account-name|auth\/sign-out/);
  }
);

test.skipIf(!testDatabaseUrl)('keeps the header usable in portrait and landscape', async (t) => {
  const pool = await testDatabase(t);
  const repo = new PosRepository(pool);
  const app = await httpApp(t, repo, undefined, true);
  const session = await app.signIn('header-owner');
  const owner = await repo.account('https://identity.example', 'header-owner');
  const name = 'LongShopkeeperName'.repeat(4);
  const shopName = 'NorthCounter'.repeat(6);
  await pool.query('UPDATE accounts SET name = $1 WHERE id = $2', [name, owner]);
  await app.post('/shops/new', store, session);
  await app.post('/shops/new', { ...store, name: shopName }, session);
  const shop = (await repo.shops(owner)).find((shop) => shop.display_name === shopName)!;
  const sale = await app.post(
    '/payments',
    { shop: shop.id, amount: '3.50', submission: randomUUID() },
    session
  );
  expect(sale.status).toBe(303);

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 650 } });
    page.setDefaultTimeout(5000);
    await page.context().addCookies([
      { name: 'pos_session', value: session.slice('pos_session='.length), url: app.origin },
      { name: 'pos_text_size', value: 'larger', url: app.origin },
    ]);
    const header = page.locator('header');
    const activeShop = header.getByRole('link', { name: shopName });
    const language = header.locator('.language-menu summary');
    const textSize = header.locator('.text-size-menu summary');
    const noPageOverflow = async () =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
        page.viewportSize()?.width
      );
    for (const path of ['/store', `/reports?shop=${shop.id}`, sale.headers.get('location')!]) {
      await page.goto(app.origin + path);
      await activeShop.click();
      expect(new URL(page.url()).pathname).toBe('/');
    }
    for (const [label, locale] of [
      ['English', 'en-SG'],
      ['简体中文', 'zh-Hans-SG'],
    ] as const) {
      await language.click();
      await header.getByRole('button', { name: label, exact: true }).click();
      expect(await page.locator('html').getAttribute('lang')).toBe(locale);
      await noPageOverflow();
      expect(await header.locator('.account-name').textContent()).toBe(name);
      expect(await header.locator('.header-account button').isVisible()).toBe(true);
      expect(await activeShop.isVisible()).toBe(true);
      expect(await textSize.isVisible()).toBe(true);
      const fontSize = await activeShop.evaluate((link) => ({
        shop: Number.parseFloat(getComputedStyle(link).fontSize),
        neighbor: Number.parseFloat(getComputedStyle(link.nextElementSibling!).fontSize),
      }));
      expect(fontSize.shop).toBeGreaterThan(fontSize.neighbor);
    }
    for (const viewport of [
      { width: 667, height: 375 },
      { width: 568, height: 320 },
    ]) {
      await page.setViewportSize(viewport);
      await noPageOverflow();
      const centers = await header
        .locator('a, .account-name, .header-account button, summary')
        .evaluateAll((elements) =>
          elements.map((element) => {
            const { top, height } = element.getBoundingClientRect();
            return top + height / 2;
          })
        );
      expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(6);
      expect(
        await header.locator('.header-row').evaluate((row) => row.scrollWidth > row.clientWidth)
      ).toBe(true);
    }
    await header.locator('.brand').focus();
    for (const selector of [
      '.active-shop',
      '.switch-shop',
      'a[href^="/reports"]',
      'a[href="/store"]',
      '.header-account button',
      '.text-size-menu summary',
      '.language-menu summary',
    ]) {
      await page.keyboard.press('Tab');
      expect(
        await header.locator(selector).evaluate((element) => element === document.activeElement)
      ).toBe(true);
    }
    await language.press('Enter');
    await header.getByRole('button', { name: 'English', exact: true }).click();
    await textSize.click();
    await header.getByRole('button', { name: 'Standard', exact: true }).click();
    expect(await page.locator('html').getAttribute('data-text')).toBeNull();
    await header.getByRole('link', { name: 'Switch shop' }).click();
    await page.getByRole('button', { name: 'North counter', exact: true }).click();
    await header.getByRole('link', { name: 'North counter', exact: true }).waitFor();
    const signOut = header.getByRole('button', { name: 'Sign out' });
    await signOut.press('Enter');
    await page.getByRole('link', { name: 'Continue with Google' }).waitFor();
    expect(await header.locator('.account-name').count()).toBe(0);
    expect(await signOut.count()).toBe(0);
  } finally {
    await browser.close();
  }
});
