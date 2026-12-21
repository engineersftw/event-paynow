import { chromium, type Page } from 'playwright';
import { expect, type TestContext, test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

const preference = 'pos_checkout_header';
const checkoutHeader = '#checkout-header';
const tablet = { width: 1024, height: 600 };

async function setUpCheckout(t: TestContext) {
  const pool = await testDatabase(t);
  const repo = new PosRepository(pool);
  const app = await httpApp(t, repo, undefined, true);
  const session = await app.signIn('owner');
  const account = await repo.account('https://identity.example', 'owner');
  const create = await app.post(
    '/shops/new',
    { name: 'North counter', proxy: '91234567', registered: 'yes', recipient: 'North counter' },
    session
  );
  expect(create.status).toBe(303);
  const [shop] = await repo.shops(account);
  return { ...app, pool, shop: shop!, session };
}

async function signInPage(page: Page, origin: string, session: string) {
  await page
    .context()
    .addCookies([
      { name: 'pos_session', value: session.slice('pos_session='.length), url: origin },
    ]);
}

test.skipIf(!testDatabaseUrl)(
  'checkout cards sit close to the header and the native toggle preserves a draft',
  async (t) => {
    const app = await setUpCheckout(t);
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({
        viewport: tablet,
        hasTouch: true,
        javaScriptEnabled: false,
      });
      page.setDefaultTimeout(5000);
      await signInPage(page, app.origin, app.session);
      await page.goto(app.origin);
      const [header, sale, recent] = await Promise.all(
        ['header', '.checkout', '.recent'].map((selector) => page.locator(selector).boundingBox())
      );
      const gap = sale!.y - header!.y - header!.height;
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThanOrEqual(16);
      expect(recent!.y).toBe(sale!.y);
      const headerToggle = page.locator('.checkout-header-toggle');
      const amount = page.locator('#amount');
      const description = page.locator('#description');
      const submission = page.locator('[name=submission]');
      const submissionId = await submission.inputValue();
      const expandedAmount = (await amount.boundingBox())!.y;
      await amount.fill('23.50');
      await description.fill('Walk-in sale');
      await page.locator('label[for=method-cash]').tap();
      const saleForm = page.locator('form[action="/payments/checkout"]');
      const assertDraft = async (value: string) => {
        expect(await amount.inputValue()).toBe(value);
        expect(await description.inputValue()).toBe('Walk-in sale');
        expect(await page.locator('#method-cash').isChecked()).toBe(true);
        expect(await submission.inputValue()).toBe(submissionId);
        expect(await saleForm.locator('[name=shop]').inputValue()).toBe(app.shop.id);
        expect(await page.locator('.checkout .store-name').textContent()).toBe('North counter');
      };
      expect(await headerToggle.ariaSnapshot()).toContain('Hide header');
      await headerToggle.tap();
      expect(await headerToggle.ariaSnapshot()).toContain('Show header');
      expect(await page.locator('.topbar').isVisible()).toBe(false);
      expect((await amount.boundingBox())!.y).toBeLessThan(expandedAmount);
      await headerToggle.press('Tab');
      expect(await amount.evaluate((field) => field === document.activeElement)).toBe(true);
      await assertDraft('23.50');
      expect(page.url()).toBe(`${app.origin}/`);
      await headerToggle.press('Enter');
      await assertDraft('23.50');
      const languageMenu = page.locator('.language-menu summary');
      await languageMenu.tap();
      await page.getByRole('button', { name: '简体中文' }).tap();
      expect(await headerToggle.ariaSnapshot()).toContain('隐藏页眉');
      await headerToggle.press('Space');
      expect(await headerToggle.ariaSnapshot()).toContain('显示页眉');
      await headerToggle.tap();
      await page.locator('#description').fill('Walk-in sale');
      await amount.fill('bad');
      await page.locator('label[for=method-cash]').tap();
      const invalidSubmissionId = await submission.inputValue();
      const invalidResponse = page.waitForResponse((response) => response.status() === 422);
      await saleForm.locator('button.primary').tap();
      expect((await invalidResponse).status()).toBe(422);
      const error = await page.locator('.checkout .error').textContent();
      expect(error).toBeTruthy();
      await headerToggle.tap();
      await headerToggle.press('Enter');
      expect(await page.locator('.checkout .error').textContent()).toBe(error);
      expect(await amount.inputValue()).toBe('bad');
      expect(await description.inputValue()).toBe('Walk-in sale');
      expect(await page.locator('#method-cash').isChecked()).toBe(true);
      expect(await submission.inputValue()).toBe(invalidSubmissionId);
      expect(await saleForm.locator('[name=shop]').inputValue()).toBe(app.shop.id);
      expect((await app.pool.query('SELECT reference FROM payments')).rowCount).toBe(0);
    } finally {
      await browser.close();
    }
  }
);

test.skipIf(!testDatabaseUrl)(
  'checkout alone remembers the header across reloads and PayNow and Cash sales',
  async (t) => {
    const app = await setUpCheckout(t);
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: tablet });
      page.setDefaultTimeout(5000);
      await signInPage(page, app.origin, app.session);
      const initial = await page.goto(app.origin);
      const nonce = initial
        ?.headers()
        ['content-security-policy']?.match(/script-src 'nonce-([^']+)'/)?.[1];
      expect(nonce).toBeTruthy();
      expect(
        await page.locator('script').evaluate((script: HTMLScriptElement) => script.nonce)
      ).toBe(nonce);
      const disclosure = page.locator(checkoutHeader);
      const toggle = disclosure.locator(':scope > summary');
      const isOpen = () => disclosure.evaluate((element: HTMLDetailsElement) => element.open);
      expect(await isOpen()).toBe(true);
      await page.evaluate((key) => localStorage.setItem(key, 'unsupported'), preference);
      await page.reload();
      expect(await isOpen()).toBe(true);
      await toggle.click();
      const assertPreference = (value: string) =>
        expect
          .poll(() => page.evaluate((key) => localStorage.getItem(key), preference))
          .toBe(value);
      await assertPreference('collapsed');
      await page.reload();
      expect(await isOpen()).toBe(false);

      const invalid = page.waitForResponse((response) => response.status() === 422);
      await page.locator('#amount').fill('bad');
      await page.getByRole('button', { name: 'Generate PayNow QR' }).click();
      const validation = await invalid;
      const errorNonce = validation
        .headers()
        ['content-security-policy']?.match(/script-src 'nonce-([^']+)'/)?.[1];
      expect(errorNonce).toBeTruthy();
      expect(errorNonce).not.toBe(nonce);
      expect(await isOpen()).toBe(false);
      for (const method of ['PayNow', 'Cash']) {
        await page.locator('#amount').fill('5.00');
        if (method === 'Cash') await page.locator('label[for=method-cash]').click();
        await page.locator('.checkout button.primary').click();
        expect(new URL(page.url()).pathname).toMatch(/^\/payments\/[A-Z2-7]{10}$/);
        expect(await disclosure.count()).toBe(0);
        expect(await page.locator('.topbar').isVisible()).toBe(true);
        if (method === 'PayNow') {
          await page.getByRole('button', { name: 'Mark as received' }).click();
        }
        await page.getByRole('link', { name: 'New sale', exact: true }).click();
        expect(await isOpen()).toBe(false);
      }

      for (const path of ['/reports', '/store', '/shops', '/profile']) {
        const response = await page.goto(app.origin + path);
        expect(response?.status()).toBe(200);
        expect(response?.headers()['content-security-policy']).not.toContain('script-src');
        expect(await disclosure.count()).toBe(0);
        expect(await page.locator('.topbar').isVisible()).toBe(true);
      }
      await page.goto(app.origin);
      await toggle.click();
      await assertPreference('expanded');
      await page.reload();
      expect(await isOpen()).toBe(true);
      await toggle.click();
      await assertPreference('collapsed');
      await page.context().clearCookies({ name: 'pos_session' });
      await page.goto(app.origin);
      expect(await disclosure.count()).toBe(0);
      expect(await page.locator('.topbar').isVisible()).toBe(true);

      const fresh = await browser.newPage({ viewport: tablet });
      await signInPage(fresh, app.origin, app.session);
      await fresh.goto(app.origin);
      expect(await fresh.locator(`${checkoutHeader}[open]`).count()).toBe(1);
      await fresh.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new DOMException('Storage blocked', 'SecurityError');
          },
        });
      });
      await fresh.reload();
      expect(await fresh.locator(`${checkoutHeader}[open]`).count()).toBe(1);
      await fresh.locator('.checkout-header-toggle').click();
      expect(await fresh.locator(`${checkoutHeader}[open]`).count()).toBe(0);
      await fresh.locator('.checkout-header-toggle').click();
      expect(await fresh.locator(`${checkoutHeader}[open]`).count()).toBe(1);
    } finally {
      await browser.close();
    }
  }
);
