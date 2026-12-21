import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { expect, test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

const store = {
  name: 'North counter',
  proxy: '91234567',
  registered: 'yes',
  recipient: 'Recipient name',
};

test.skipIf(!testDatabaseUrl).for([false, true])(
  'uses the signed-in profile and localized fallback with shared shops set to %s',
  async (sharedShops, t) => {
    const pool = await testDatabase(t);
    const app = await httpApp(t, new PosRepository(pool), undefined, sharedShops);
    const first = await app.signIn('first');
    const second = await app.signIn('second');
    await pool.query('UPDATE accounts SET name = $1 WHERE subject = $2', ['<First & Co>', 'first']);
    await pool.query("UPDATE accounts SET name = ' ' WHERE subject = 'second'");
    const profile = async (session: string) => {
      const response = await app.get('/profile', session);
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      return response.text();
    };
    const [firstProfile, secondProfile] = await Promise.all([profile(first), profile(second)]);
    expect(firstProfile).toContain('<p class="profile-name">&lt;First &amp; Co&gt;</p>');
    expect(firstProfile.includes('class="shop-menu"')).toBe(sharedShops);
    expect(firstProfile).not.toContain('second@example.com');
    expect(secondProfile).toContain('<p class="profile-name">second@example.com</p>');
    expect(secondProfile).not.toContain('&lt;First');
    await pool.query("UPDATE accounts SET email = NULL WHERE subject = 'second'");
    expect(await profile(second)).toContain('<p class="profile-name">Shopkeeper</p>');
    expect(await profile(`${second}; pos_locale=zh-Hans-SG`)).toContain(
      '<p class="profile-name">店铺成员</p>'
    );
    const anonymous = await app.get('/profile');
    expect(anonymous.status).toBe(401);
    expect(await anonymous.text()).not.toMatch(
      /profile-name|auth\/sign-out|href="\/profile"|shop-menu/
    );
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
  for (const index of Array.from({ length: 8 }, (_, index) => index + 1)) {
    await app.post('/shops/new', { ...store, name: `Counter ${index}` }, session);
  }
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
    const page = await browser.newPage({
      viewport: { width: 320, height: 650 },
      hasTouch: true,
      javaScriptEnabled: false,
    });
    page.setDefaultTimeout(5000);
    await page.context().addCookies([
      { name: 'pos_session', value: session.slice('pos_session='.length), url: app.origin },
      { name: 'pos_text_size', value: 'larger', url: app.origin },
    ]);
    const header = page.locator('header');
    const checkoutToggle = header.locator('.checkout-header-toggle');
    const activeShop = header.getByRole('link', { name: shopName });
    const profile = header.locator('.profile-link');
    const profileName = page.locator('.profile-name');
    const signOut = page.locator('.profile-sign-out');
    const language = header.locator('.language-menu summary');
    const textSize = header.locator('.text-size-menu summary');
    const shopMenu = header.locator('.shop-menu');
    const shopTrigger = shopMenu.locator('summary');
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
      await checkoutToggle.tap();
      expect(await page.locator('#amount').isVisible()).toBe(true);
      expect(await checkoutToggle.isVisible()).toBe(true);
      await noPageOverflow();
      await checkoutToggle.press('Enter');
      expect(await activeShop.isVisible()).toBe(true);
      expect(await header.textContent()).not.toContain(name);
      expect(await header.locator('[action="/auth/sign-out"]').count()).toBe(0);
      await shopTrigger.tap();
      const panel = shopMenu.locator('.shop-options');
      expect(
        await panel.evaluate(
          (element) =>
            element.scrollHeight > element.clientHeight &&
            element.scrollWidth === element.clientWidth
        )
      ).toBe(true);
      expect(await panel.locator('[aria-current=true]').textContent()).toBe(shopName);
      expect(await panel.locator(':scope > :last-child').getAttribute('href')).toBe('/shops');
      await noPageOverflow();
      await shopTrigger.tap();
      await profile.click();
      expect(new URL(page.url()).pathname).toBe('/profile');
      expect(await profileName.textContent()).toBe(name);
      expect(await signOut.isVisible()).toBe(true);
      await noPageOverflow();
      expect(await activeShop.isVisible()).toBe(true);
      expect(await textSize.isVisible()).toBe(true);
      const fontSize = await activeShop.evaluate((link) => ({
        shop: Number.parseFloat(getComputedStyle(link).fontSize),
        neighbor: Number.parseFloat(getComputedStyle(link.nextElementSibling!).fontSize),
      }));
      expect(fontSize.shop).toBeGreaterThan(fontSize.neighbor);
      await activeShop.click();
    }
    for (const viewport of [
      { width: 667, height: 375 },
      { width: 568, height: 320 },
    ]) {
      await page.setViewportSize(viewport);
      await noPageOverflow();
      const centers = await header.locator('a:visible, summary').evaluateAll((elements) =>
        elements.map((element) => {
          const { top, height } = element.getBoundingClientRect();
          return top + height / 2;
        })
      );
      expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(6);
      expect(
        await header.locator('.header-row').evaluate((row) => row.scrollWidth > row.clientWidth)
      ).toBe(true);
      await checkoutToggle.tap();
      await noPageOverflow();
      expect(await header.locator('.topbar').isVisible()).toBe(false);
      await checkoutToggle.press('Enter');
    }
    await header.locator('.brand').focus();
    for (const selector of [
      '.active-shop',
      'a[href^="/reports"]',
      'a[href="/store"]',
      '.shop-menu summary',
      '.text-size-menu summary',
      '.language-menu summary',
      '.profile-link',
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
    await shopTrigger.press('Enter');
    expect(await shopMenu.locator('.shop-options').isVisible()).toBe(true);
    await shopMenu.getByRole('button', { name: 'North counter', exact: true }).press('Enter');
    await header.getByRole('link', { name: 'North counter', exact: true }).waitFor();
    expect(new URL(page.url()).pathname).toBe('/');
    await shopTrigger.tap();
    await shopMenu.getByRole('button', { name: shopName, exact: true }).tap();
    await activeShop.waitFor();
    await shopTrigger.tap();
    await shopMenu.getByRole('link', { name: 'All shops' }).tap();
    await page.waitForURL('**/shops');
    await profile.click();
    const profileFont = await profileName.evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).fontSize)
    );
    const signOutFont = await signOut.evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).fontSize)
    );
    expect(signOutFont).toBeLessThan(profileFont);
    await language.click();
    await header.getByRole('button', { name: '简体中文', exact: true }).click();
    expect(new URL(page.url()).pathname).toBe('/profile');
    expect(await page.locator('html').getAttribute('lang')).toBe('zh-Hans-SG');
    await textSize.click();
    await header.locator('button[value="larger"]').click();
    expect(new URL(page.url()).pathname).toBe('/profile');
    expect(await page.locator('html').getAttribute('data-text')).toBe('larger');
    await signOut.press('Enter');
    await page.getByRole('link', { name: '使用 Google 账号登录' }).waitFor();
    expect(await profile.count()).toBe(0);
    expect(await signOut.count()).toBe(0);
    expect((await app.get('/profile', session)).status).toBe(401);
  } finally {
    await browser.close();
  }
});
