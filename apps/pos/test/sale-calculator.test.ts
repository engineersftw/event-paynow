import { type Browser, chromium, type Page } from 'playwright';
import { expect, type TestContext, test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

async function setup(t: TestContext) {
  const pool = await testDatabase(t);
  const app = await httpApp(t, new PosRepository(pool), undefined, true);
  const session = await app.signIn('calculator-owner');
  const shop = await app.post(
    '/shops/new',
    { name: 'Counter', proxy: '91234567', registered: 'yes', recipient: 'Counter' },
    session
  );
  expect(shop.status).toBe(303);
  const browser = await chromium.launch();
  t.onTestFinished(() => browser.close());
  async function openCheckout(options: Parameters<Browser['newPage']>[0]) {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(5000);
    await page
      .context()
      .addCookies([
        { name: 'pos_session', value: session.slice('pos_session='.length), url: app.origin },
      ]);
    await page.goto(app.origin);
    return page;
  }
  return { app, openCheckout, pool };
}

async function enter(page: Page, keys: string) {
  for (const key of keys) await page.keyboard.press(key);
}

test.skipIf(!testDatabaseUrl)(
  'calculator is touch and keyboard accessible on narrow checkout',
  async (t) => {
    const { app, openCheckout } = await setup(t);
    const page = await openCheckout({ viewport: { width: 320, height: 600 }, hasTouch: true });
    await page.context().addCookies([
      { name: 'pos_text_size', value: 'larger', url: app.origin },
      { name: 'pos_locale', value: 'zh-Hans-SG', url: app.origin },
    ]);
    await page.reload();
    const opener = page.getByRole('button', { name: '计算器' });
    await opener.tap();
    const dialog = page.getByRole('dialog', { name: '计算器' });
    expect(await dialog.isVisible()).toBe(true);
    expect(await dialog.evaluate((el) => el.matches(':modal'))).toBe(true);
    expect(await page.locator('html').getAttribute('data-text')).toBe('larger');
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.locator('#amount').evaluate((el: HTMLElement) => el.focus());
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await dialog.getByRole('button', { name: '4', exact: true }).tap();
    await dialog.getByRole('button', { name: '乘', exact: true }).tap();
    await enter(page, '3.75=');
    expect(await dialog.locator('output').textContent()).toBe('SGD 15.00');
    expect(await dialog.getByRole('button', { name: '应用金额' }).isEnabled()).toBe(true);
    await page.keyboard.press('Escape');
    expect(await dialog.isVisible()).toBe(false);

    const manual = await openCheckout({ javaScriptEnabled: false });
    expect(await manual.locator('#open-sale-calculator').isVisible()).toBe(false);
    await manual.getByLabel('Amount', { exact: true }).fill('3.50');
    expect(await manual.locator('#amount').inputValue()).toBe('3.50');
  }
);

test.skipIf(!testDatabaseUrl)(
  'apply updates only Amount and the normal PayNow and Cash actions save it',
  async (t) => {
    const { app, openCheckout, pool } = await setup(t);
    const page = await openCheckout({ viewport: { width: 1024, height: 600 } });
    const opener = page.getByRole('button', { name: 'Calculator' });
    const dialog = page.getByRole('dialog', { name: 'Calculator' });
    const amount = page.getByLabel('Amount', { exact: true });
    const description = page.getByLabel('Description (optional)', { exact: true });
    const apply = dialog.getByRole('button', { name: 'Apply amount' });

    await amount.fill('4.25');
    for (const close of ['Cancel', 'Escape']) {
      await opener.click();
      // The calculator starts from the amount already in the field.
      expect(await dialog.locator('output').textContent()).toBe('SGD 4.25');
      await dialog.getByRole('button', { name: 'Clear' }).click();
      expect(await apply.isEnabled()).toBe(false);
      await enter(page, '1/0');
      expect(await apply.isEnabled()).toBe(false);
      expect(
        await dialog.getByRole('status').filter({ hasText: 'Cannot divide by zero' }).count()
      ).toBe(1);
      if (close === 'Cancel') await dialog.getByRole('button', { name: close }).click();
      else await page.keyboard.press(close);
      expect(await dialog.isVisible()).toBe(false);
      expect(await amount.inputValue()).toBe('4.25');
      await expect.poll(() => opener.evaluate((el) => el === document.activeElement)).toBe(true);
    }

    const sales = [
      {
        method: 'paynow',
        keys: '4.80+2.35+1.10',
        amount: '8.25',
        cents: 825,
        action: 'Generate PayNow QR',
      },
      { method: 'cash', keys: '1.01/2', amount: '0.51', cents: 51, action: 'Record cash received' },
    ] as const;
    for (const [index, sale] of sales.entries()) {
      const draft = `Counter sale ${index + 1}`;
      await description.fill(draft);
      await page.locator(`label[for=method-${sale.method}]`).click();
      const submission = page.locator('[name=submission]');
      const id = await submission.inputValue();
      await opener.click();
      await dialog.getByRole('button', { name: 'Clear' }).click();
      await enter(page, sale.keys);
      expect(await dialog.locator('output').textContent()).toBe(`SGD ${sale.amount}`);
      await apply.click();
      expect(await dialog.isVisible()).toBe(false);
      expect(await amount.inputValue()).toBe(sale.amount);
      expect(await description.inputValue()).toBe(draft);
      expect(await page.locator(`#method-${sale.method}`).isChecked()).toBe(true);
      expect(await submission.inputValue()).toBe(id);
      await expect.poll(() => opener.evaluate((el) => el === document.activeElement)).toBe(true);
      expect(page.url()).toBe(`${app.origin}/`);
      expect((await pool.query('SELECT reference FROM payments')).rowCount).toBe(index);
      await page.getByRole('button', { name: sale.action }).click();
      await page.waitForURL(/\/payments\/[A-Z2-7]{10}$/);
      const path = new URL(page.url()).pathname;
      expect(path).toMatch(/^\/payments\/[A-Z2-7]{10}$/);
      const saved = await pool.query(
        'SELECT amount_cents, payment_method, description, status FROM payments WHERE reference = $1',
        [path.split('/').at(-1)]
      );
      expect(saved.rows).toEqual([
        {
          amount_cents: sale.cents,
          payment_method: sale.method,
          description: draft,
          status: sale.method === 'cash' ? 'received' : 'pending',
        },
      ]);
      if (index + 1 < sales.length) await page.goto(app.origin);
    }
  }
);

test.skipIf(!testDatabaseUrl)(
  'calculator keys keep readable text when hovered, tapped and pressed',
  async (t) => {
    const { openCheckout } = await setup(t);
    const rgb = (value: string) => value.replaceAll(' ', '');
    const read = (key: ReturnType<Page['locator']>) =>
      key.evaluate((element) => {
        const style = getComputedStyle(element);
        return { background: style.backgroundColor, color: style.color };
      });

    // A touch screen keeps :hover after a tap; the key must not turn dark with purple text.
    const phone = await openCheckout({ viewport: { width: 360, height: 700 }, hasTouch: true });
    await phone.locator('#open-sale-calculator').tap();
    const six = phone.locator('.calculator-keys button[data-key="6"]');
    const resting = await read(six);
    await six.tap();
    await phone.locator('#sale-calculator-title').tap();
    expect(await read(six)).toEqual(resting);
    expect(rgb((await read(phone.locator('#open-sale-calculator'))).background)).not.toBe(
      'rgb(77,32,104)'
    );

    // A mouse gets a light hover and white text while pressed.
    const desktop = await openCheckout({ viewport: { width: 900, height: 700 } });
    await desktop.locator('#open-sale-calculator').click();
    const key = desktop.locator('.calculator-keys button[data-key="6"]');
    await key.hover();
    expect(rgb((await read(key)).background)).toBe('rgb(233,223,241)');
    expect(rgb((await read(key)).color)).toBe('rgb(101,42,136)');
    await desktop.mouse.down();
    expect(rgb((await read(key)).color)).toBe('rgb(255,255,255)');
    await desktop.mouse.up();
  }
);

test.skipIf(!testDatabaseUrl)(
  'the calculator keeps one frame size and blocks double-tap zoom',
  async (t) => {
    const { app, openCheckout } = await setup(t);
    for (const [width, locale, size] of [
      [360, 'en-SG', 'standard'],
      [320, 'zh-Hans-SG', 'larger'],
    ] as const) {
      const page = await openCheckout({ viewport: { width, height: 700 }, hasTouch: true });
      await page.context().addCookies([
        { name: 'pos_text_size', value: size, url: app.origin },
        { name: 'pos_locale', value: locale, url: app.origin },
      ]);
      await page.reload();
      await page.locator('#open-sale-calculator').tap();
      const dialog = page.locator('#sale-calculator');
      const frame = async () => {
        const box = await dialog.boundingBox();
        return box && { y: Math.round(box.y), height: Math.round(box.height) };
      };
      const resting = await frame();
      expect(resting).toBeTruthy();
      for (const key of ['9', '9', '9', '9', '9', '9', '9', '9', '+', '1', '=']) {
        await page.locator(`.calculator-keys button[data-key="${key}"]`).tap();
        expect(await frame()).toEqual(resting);
      }
      // A division by zero shows a message; the frame still does not move.
      await page.locator('[data-key="clear"]').tap();
      for (const key of ['6', '/', '0']) {
        await page.locator(`.calculator-keys button[data-key="${key}"]`).tap();
      }
      expect(await page.locator('[data-status]').textContent()).not.toBe('');
      expect(await frame()).toEqual(resting);
      await page.locator('[data-key="clear"]').tap();
      expect(await frame()).toEqual(resting);
      // Rapid taps must not zoom the page.
      expect(
        await page
          .locator('.calculator-keys button[data-key="6"]')
          .evaluate((element) => getComputedStyle(element).touchAction)
      ).toBe('manipulation');
      expect(await page.evaluate(() => visualViewport?.scale)).toBe(1);
    }
  }
);

test.skipIf(!testDatabaseUrl)(
  'the calculator opens with the amount already in the field',
  async (t) => {
    const { openCheckout } = await setup(t);
    const page = await openCheckout({ viewport: { width: 360, height: 700 } });
    const amount = page.getByLabel('Amount', { exact: true });
    const dialog = page.getByRole('dialog', { name: 'Calculator' });
    const opener = page.getByRole('button', { name: 'Calculator' });
    const apply = dialog.getByRole('button', { name: 'Apply amount' });
    const open = async (value: string) => {
      await amount.fill(value);
      await opener.click();
      return {
        entry: await dialog.locator('[data-entry]').textContent(),
        total: await dialog.locator('output').textContent(),
      };
    };
    const close = () => dialog.getByRole('button', { name: 'Cancel' }).click();

    expect(await open('26')).toEqual({ entry: '26', total: 'SGD 26.00' });
    // The shown amount can be used as it is, or continued with more keys.
    expect(await apply.isEnabled()).toBe(true);
    await enter(page, '+4=');
    expect(await dialog.locator('output').textContent()).toBe('SGD 30.00');
    await close();
    expect(await amount.inputValue()).toBe('26');

    expect(await open(' 12.5 ')).toEqual({ entry: '12.5', total: 'SGD 12.50' });
    await page.keyboard.press('Backspace');
    expect(await dialog.locator('output').textContent()).toBe('SGD 12.00');
    await close();

    expect(await open('007.10')).toEqual({ entry: '7.10', total: 'SGD 7.10' });
    await close();

    // Empty, zero or non-numeric fields start empty.
    for (const value of ['', 'abc', '1,000', '1.234', '-5']) {
      expect(await open(value), value).toEqual({ entry: '', total: '—' });
      expect(await apply.isEnabled()).toBe(false);
      await close();
    }

    // Applying the seeded amount unchanged keeps the field as it was.
    await open('26');
    await apply.click();
    expect(await amount.inputValue()).toBe('26.00');
  }
);

test.skipIf(!testDatabaseUrl)(
  'the calculator button matches the amount field height at every size',
  async (t) => {
    const { app, openCheckout } = await setup(t);
    const sizes = [
      { width: 1340, height: 700, text: 'standard' },
      { width: 1024, height: 600, text: 'larger' },
      { width: 390, height: 700, text: 'standard' },
      { width: 320, height: 650, text: 'larger' },
    ] as const;
    for (const { width, height, text } of sizes) {
      const page = await openCheckout({ viewport: { width, height }, hasTouch: true });
      await page.context().addCookies([{ name: 'pos_text_size', value: text, url: app.origin }]);
      await page.reload();
      const label = `${width}px ${text}`;
      const field = page.locator('.checkout-amount .amount-field');
      const button = page.locator('#open-sale-calculator');
      await page.getByLabel('Amount', { exact: true }).fill('99999.99');
      const [f, b] = await Promise.all([field.boundingBox(), button.boundingBox()]);
      expect(Math.abs(f!.height - b!.height), `${label} height`).toBeLessThanOrEqual(1);
      expect(Math.abs(f!.y - b!.y), `${label} top`).toBeLessThanOrEqual(1);
      expect(b!.width, label).toBeGreaterThanOrEqual(44);
      expect(b!.width, label).toBeLessThan(b!.height);
      // The button follows the field's height; it must not make the field taller.
      const withButton = f!.height;
      await button.evaluate((element) => {
        (element as HTMLElement).hidden = true;
      });
      expect(Math.abs((await field.boundingBox())!.height - withButton), label).toBeLessThanOrEqual(
        1
      );
      await button.evaluate((element) => {
        (element as HTMLElement).hidden = false;
      });
      // On wide screens the width follows the text size (3.5 rem); on phones it is a 44 px column.
      const rem = await page.evaluate(() =>
        Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
      );
      if (width > 440) expect(Math.abs(b!.width - 3.5 * rem), label).toBeLessThanOrEqual(1);
      else expect(Math.round(b!.width), label).toBe(44);
      // The icon scales with the button and stays inside it.
      const icon = (await page.locator('#open-sale-calculator .icon').boundingBox())!;
      expect(icon.width, label).toBeGreaterThanOrEqual(22);
      expect(icon.width, label).toBeLessThanOrEqual(b!.width);
      // Nothing scrolls sideways and the amount stays readable beside the button.
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width
      );
      // (At 320 px with Extra large text the amount is already tight without the button.)
      if (width >= 390) {
        await page.getByLabel('Amount', { exact: true }).fill('12.50');
        expect(
          await page.locator('#amount').evaluate((input) => input.scrollWidth <= input.clientWidth),
          `${label} amount clipped`
        ).toBe(true);
      }
      await button.tap();
      expect(await page.getByRole('dialog', { name: 'Calculator' }).isVisible()).toBe(true);
    }
  }
);

test.skipIf(!testDatabaseUrl)('the calculator Cancel button is light gray', async (t) => {
  const { openCheckout } = await setup(t);
  const page = await openCheckout({ viewport: { width: 1024, height: 700 } });
  await page.locator('#open-sale-calculator').click();
  const read = (selector: string) =>
    page.locator(selector).evaluate((element) => {
      const style = getComputedStyle(element);
      return { background: style.backgroundColor, color: style.color };
    });
  const cancel = page.locator('.calculator-actions [data-cancel]');
  expect(await read('.calculator-actions [data-cancel]')).toEqual({
    background: 'rgb(231, 229, 234)',
    color: 'rgb(101, 42, 136)',
  });
  // The keys keep their light purple, so Cancel reads as a different kind of button.
  expect((await read('.calculator-keys [data-key="6"]')).background).toBe('rgb(243, 237, 247)');
  await cancel.hover();
  expect((await read('.calculator-actions [data-cancel]')).background).toBe('rgb(219, 216, 224)');
  await page.mouse.down();
  expect(await read('.calculator-actions [data-cancel]')).toEqual({
    background: 'rgb(101, 42, 136)',
    color: 'rgb(255, 255, 255)',
  });
  await page.mouse.up();
});

test.skipIf(!testDatabaseUrl)(
  'calculator messages appear inside the display without moving the frame',
  async (t) => {
    const { app, openCheckout } = await setup(t);
    for (const [width, text, locale] of [
      [390, 'standard', 'en-SG'],
      [320, 'larger', 'en-SG'],
      [320, 'larger', 'zh-Hans-SG'],
      [320, 'larger', 'ms-SG'],
      [320, 'larger', 'ta-SG'],
    ] as const) {
      const label = `${width}px ${text} ${locale}`;
      const page = await openCheckout({ viewport: { width, height: 800 }, hasTouch: true });
      await page.context().addCookies([
        { name: 'pos_text_size', value: text, url: app.origin },
        { name: 'pos_locale', value: locale, url: app.origin },
      ]);
      await page.reload();
      await page.locator('#open-sale-calculator').tap();
      const dialog = page.locator('#sale-calculator');
      const display = page.locator('.calculator-display');
      const status = page.locator('[data-status]');
      const total = page.locator('[data-preview]');
      const key = (name: string) => page.locator(`.calculator-keys button[data-key="${name}"]`);
      const box = async (locator: ReturnType<Page['locator']>) => (await locator.boundingBox())!;
      const frame = async () => {
        const [d, s] = await Promise.all([box(dialog), box(display)]);
        return [d.x, d.y, d.width, d.height, s.height].map(Math.round);
      };
      const resting = await frame();

      // Nothing is reserved between the display and the keys.
      if (width === 390) {
        const gap = (await box(key('7'))).y - (await box(display)).y - (await box(display)).height;
        expect(gap, `${label} gap`).toBeLessThanOrEqual(16);
      }

      const messages: Array<[string[], string]> = [
        [['6', '/', '0'], 'divide'],
        [['5', '-', '8', '='], 'range'],
      ];
      for (const [keys, kind] of messages) {
        await page.locator('[data-key="clear"]').tap();
        for (const k of keys) await key(k).tap();
        const text = (await status.textContent()) ?? '';
        expect(text, `${label} ${kind}`).not.toBe('');
        // The message is inside the display, fully visible, and announced as a status.
        const [d, m] = await Promise.all([box(display), box(status)]);
        expect(m.y, label).toBeGreaterThanOrEqual(d.y);
        expect(m.y + m.height, label).toBeLessThanOrEqual(d.y + d.height + 0.5);
        expect(await status.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
        expect(await page.getByRole('status').filter({ hasText: text.trim() }).count()).toBe(1);
        expect(await total.evaluate((el) => getComputedStyle(el).visibility), label).toBe('hidden');
        expect(await frame(), `${label} ${kind} frame`).toEqual(resting);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width
        );
      }

      // Backspace and Clear bring the total back without moving anything.
      await page.locator('[data-key="backspace"]').tap();
      await page.locator('[data-key="clear"]').tap();
      expect(await status.textContent()).toBe('');
      expect(await total.evaluate((el) => getComputedStyle(el).visibility)).toBe('visible');
      expect(await frame()).toEqual(resting);
      await key('7').tap();
      await key('+').tap();
      await key('3').tap();
      expect(await total.textContent()).toBe('SGD 10.00');
      expect(await frame()).toEqual(resting);
    }
  }
);
