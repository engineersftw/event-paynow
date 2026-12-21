import { chromium, type Page } from 'playwright';
import { expect, type TestContext, test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

const preference = 'pos_checkout_header';
const checkoutHeader = '#checkout-header';
const tablet = { width: 1024, height: 600 };

async function setUpCheckout(t: TestContext, name = 'North counter') {
  const pool = await testDatabase(t);
  const repo = new PosRepository(pool);
  const app = await httpApp(t, repo, undefined, true);
  const session = await app.signIn('owner');
  const account = await repo.account('https://identity.example', 'owner');
  const create = await app.post(
    '/shops/new',
    { name, proxy: '91234567', registered: 'yes', recipient: 'North counter' },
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
  'checkout fills the content width with recent payments below at every viewport',
  async (t) => {
    const app = await setUpCheckout(t, 'North counter with a long shop name for narrow screens');
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: tablet });
      page.setDefaultTimeout(5000);
      await signInPage(page, app.origin, app.session);
      await page.goto(app.origin);

      const assertLayout = async (twoColumns: boolean) => {
        const [sale, recent, fields, method] = await Promise.all(
          ['.checkout', '.recent', '.checkout-fields', '.checkout-method'].map((selector) =>
            page.locator(selector).boundingBox()
          )
        );
        const content = await page.locator('main').evaluate((main) => {
          const style = getComputedStyle(main);
          const box = main.getBoundingClientRect();
          return {
            x: box.x + parseFloat(style.paddingLeft),
            width: box.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
          };
        });
        expect(sale!.x).toBeCloseTo(content.x, 1);
        expect(sale!.width).toBeCloseTo(content.width, 1);
        expect(recent!.x).toBe(sale!.x);
        expect(recent!.width).toBe(sale!.width);
        expect(recent!.y).toBeGreaterThanOrEqual(sale!.y + sale!.height);
        if (twoColumns) {
          expect(method!.x).toBeGreaterThan(fields!.x + fields!.width);
          expect(method!.y).toBe(fields!.y);
        } else {
          expect(method!.x).toBe(fields!.x);
          expect(method!.y).toBeGreaterThan(fields!.y + fields!.height);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
          page.viewportSize()?.width
        );
      };

      const assertCompactCard = async (twoColumns: boolean) => {
        const toggle = page.locator('.checkout-header-toggle');
        for (const collapsed of [false, true]) {
          expect(await toggle.ariaSnapshot()).toContain(collapsed ? 'Show header' : 'Hide header');
          await assertLayout(twoColumns);
          const padding = await page.locator('.checkout').evaluate((card) => {
            const style = getComputedStyle(card);
            const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
            return {
              blockStart: parseFloat(style.paddingBlockStart),
              blockEnd: parseFloat(style.paddingBlockEnd),
              inlineStart: parseFloat(style.paddingInlineStart),
              inlineEnd: parseFloat(style.paddingInlineEnd),
              rem,
            };
          });
          expect(padding.blockStart).toBe(padding.rem);
          expect(padding.blockEnd).toBe(padding.rem);
          const standardPadding = Math.min(
            2.5 * padding.rem,
            Math.max(1.25 * padding.rem, page.viewportSize()!.width * 0.04)
          );
          expect(padding.inlineStart).toBeCloseTo(standardPadding, 1);
          expect(padding.inlineEnd).toBeCloseTo(standardPadding, 1);
          if (collapsed) {
            const icon = (await toggle.boundingBox())!;
            const sale = (await page.locator('.checkout').boundingBox())!;
            expect(icon.width).toBeGreaterThanOrEqual(44);
            expect(icon.height).toBeGreaterThanOrEqual(44);
            expect(icon.x + icon.width / 2).toBeGreaterThan(sale.x + sale.width / 2);
            expect(icon.x + icon.width).toBeLessThanOrEqual(sale.x + sale.width);
            expect(icon.y).toBeLessThanOrEqual(sale.y + padding.rem);
            for (const selector of ['.checkout .store-name', '.checkout h1', '.checkout-form']) {
              const content = (await page.locator(selector).boundingBox())!;
              const overlaps =
                icon.x < content.x + content.width &&
                icon.x + icon.width > content.x &&
                icon.y < content.y + content.height &&
                icon.y + icon.height > content.y;
              expect(overlaps, selector).toBe(false);
            }
          }
          await toggle.click();
        }
      };

      await assertCompactCard(true);
      for (const viewport of [tablet, { width: 1440, height: 900 }, { width: 768, height: 900 }]) {
        await page.setViewportSize(viewport);
        await assertLayout(true);
      }
      await page.setViewportSize({ width: 767, height: 900 });
      await assertLayout(false);
      await page
        .context()
        .addCookies([{ name: 'pos_text_size', value: 'larger', url: app.origin }]);
      await page.setViewportSize({ width: 320, height: 650 });
      await page.reload();
      expect(await page.locator('html').getAttribute('data-text')).toBe('larger');
      await assertCompactCard(false);

      const deactivate = await app.post(
        '/store/status',
        { shop: app.shop.id, active: 'no' },
        app.session
      );
      expect(deactivate.status).toBe(303);
      await page.setViewportSize(tablet);
      await page.reload();
      expect(await page.locator('.checkout').textContent()).toContain('This shop is inactive');
      expect(await page.locator('.checkout-form').count()).toBe(0);
      const sale = (await page.locator('.checkout').boundingBox())!;
      const recent = (await page.locator('.recent').boundingBox())!;
      expect(recent.x).toBe(sale.x);
      expect(recent.width).toBe(sale.width);
      expect(recent.y).toBeGreaterThanOrEqual(sale.y + sale.height);
    } finally {
      await browser.close();
    }
  }
);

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
      const [header, sale] = await Promise.all(
        ['header', '.checkout'].map((selector) => page.locator(selector).boundingBox())
      );
      const gap = sale!.y - header!.y - header!.height;
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThanOrEqual(16);
      const headerToggle = page.locator('.checkout-header-toggle');
      const amount = page.locator('#amount');
      const description = page.locator('#description');
      const submission = page.locator('[name=submission]');
      const submissionId = await submission.inputValue();
      const expandedAmount = (await amount.boundingBox())!.y;
      await amount.focus();
      for (const selector of [
        '#description',
        '.tag-picker summary',
        '#method-paynow',
        '.checkout .primary',
      ]) {
        await page.keyboard.press('Tab');
        expect(
          await page.locator(selector).evaluate((field) => field === document.activeElement)
        ).toBe(true);
      }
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
      const collapsedBar = await page.locator('header').evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          height: element.getBoundingClientRect().height,
          background: style.backgroundColor,
          divider: style.borderBottomWidth,
        };
      });
      expect(collapsedBar).toEqual({ height: 0, background: 'rgba(0, 0, 0, 0)', divider: '0px' });
      expect(
        await page
          .locator('.checkout-header-show')
          .evaluate((label) => getComputedStyle(label).clipPath)
      ).toBe('inset(50%)');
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
      expect(await page.getByLabel('金额', { exact: true }).count()).toBe(1);
      expect(await page.getByLabel('备注（选填）', { exact: true }).count()).toBe(1);
      expect(await page.getByRole('group', { name: '付款方式' }).count()).toBe(1);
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

      const beforeInvalid = await page
        .locator('script')
        .evaluate((script: HTMLScriptElement) => script.nonce);
      const invalid = page.waitForResponse((response) => response.status() === 422);
      await page.locator('#amount').fill('bad');
      await page.getByRole('button', { name: 'Generate PayNow QR' }).click();
      expect((await invalid).headers()['x-pos-counter-view']).toBe('1');
      await page.locator('.checkout .error').waitFor();
      expect(
        await page.locator('script').evaluate((script: HTMLScriptElement) => script.nonce)
      ).toBe(beforeInvalid);
      expect(await isOpen()).toBe(false);
      for (const method of ['PayNow', 'Cash']) {
        await page.locator('#amount').fill('5.00');
        if (method === 'Cash') await page.locator('label[for=method-cash]').click();
        await page.locator('.checkout button.primary').click();
        await page.waitForURL(/\/payments\/[A-Z2-7]{10}$/);
        // The payment page shares the header and its stored choice.
        expect(await disclosure.count()).toBe(1);
        expect(await isOpen()).toBe(false);
        if (method === 'PayNow') {
          await page.getByRole('button', { name: 'Mark as received' }).click();
        }
        await page.getByRole('link', { name: 'New sale', exact: true }).click();
        await page.locator('.checkout-form').waitFor();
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
