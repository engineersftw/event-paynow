import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { paymentReferenceFromPayload, renderQrSvg } from '@engineersftw/sg-payment-qr';
import jsQR from 'jsqr';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { test } from 'vitest';
import { languageNames, languageShort, messages } from '../src/locale';
import { payNowQrLogo } from '../src/paynow-qr-logo';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp, responseCookie } from './http';

test.skipIf(!testDatabaseUrl)(
  'language follows the browser and returns to a safe POS page',
  async (t) => {
    const repo = new PosRepository(await testDatabase(t));
    const app = await httpApp(t, repo);
    assert.match(await (await app.get('/')).text(), /<html lang="en-SG"/);
    assert.match(await (await app.get('/', 'pos_locale=unsupported')).text(), /<html lang="en-SG"/);

    const selected = await app.post('/language', { locale: 'zh-Hans-SG', returnTo: '/' });
    assert.equal(selected.status, 303);
    assert.equal(selected.headers.get('location'), '/');
    const chinese = responseCookie(selected, 'pos_locale');
    assert.equal(chinese, 'pos_locale=zh-Hans-SG');
    assert.match(
      selected.headers.get('set-cookie') ?? '',
      /Max-Age=31536000.*HttpOnly.*SameSite=Lax/i
    );
    const signIn = await (await app.get(selected.headers.get('location')!, chinese)).text();
    assert.match(signIn, /<html lang="zh-Hans-SG"/);
    assert.match(signIn, /aria-pressed="true">简体中文/);
    assert.match(await (await app.get('/', chinese)).text(), /<html lang="zh-Hans-SG"/);

    const invalid = await app.post('/language', { locale: 'fr-FR' }, chinese);
    assert.equal(invalid.headers.get('set-cookie'), null);
    const crossOrigin = await app.post(
      '/language',
      { locale: 'en-SG' },
      chinese,
      'https://other.example'
    );
    assert.equal(crossOrigin.status, 403);
    assert.equal(crossOrigin.headers.get('set-cookie'), null);
    for (const returnTo of [
      'https://other.example',
      '//other.example',
      '/\\other.example',
      '/auth/callback?code=example',
      '/payments/ABCDEFGHIJ/receive',
    ]) {
      const response = await app.post('/language', { locale: 'zh-Hans-SG', returnTo }, chinese);
      assert.equal(response.headers.get('location'), '/');
    }

    const session = await app.signIn('owner');
    const owner = await repo.session(session.split('=')[1]!);
    assert.ok(owner);
    await repo.saveStore(owner, {
      display_name: 'Shop',
      proxy_type: 'mobile',
      proxy_value: '+6591234567',
    });
    const payment = (await repo.issue(owner, randomUUID(), 1250))!;
    const path = `/payments/${payment.reference}`;
    const signedIn = `${session}; ${chinese}`;
    const english = await app.post('/language', { locale: 'en-SG', returnTo: path }, signedIn);
    assert.equal(english.headers.get('location'), path);
    assert.equal(responseCookie(english, 'pos_locale'), 'pos_locale=en-SG');
    assert.match(
      await (await app.get(path, `${session}; pos_locale=en-SG`)).text(),
      /<html lang="en-SG"/
    );
    assert.equal((await repo.payment(owner, payment.reference))?.status, 'pending');

    const signedOut = await app.post('/auth/sign-out', {}, signedIn);
    assert.equal(responseCookie(signedOut, 'pos_locale'), undefined);
    assert.match(await (await app.get('/', chinese)).text(), /<html lang="zh-Hans-SG"/);
    const newSession = await app.signIn('owner');
    assert.match(
      await (await app.get('/', `${newSession}; ${chinese}`)).text(),
      /<html lang="zh-Hans-SG"/
    );
  }
);

test.skipIf(!testDatabaseUrl)(
  'Chinese sign-in, setup and checkout preserve values and use Singapore time',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const app = await httpApp(t, repo);
    const chinese = 'pos_locale=zh-Hans-SG';
    assert.match(await (await app.get('/', chinese)).text(), /使用 Google 账号登录/);
    assert.match(await (await app.get('/auth/callback', chinese)).text(), /<title>登录失败/);
    const session = await app.signIn('shopkeeper');
    const signedIn = `${session}; ${chinese}`;
    assert.match(await (await app.get('/store', signedIn)).text(), /设置店铺/);
    const label = '茶 <店>';
    const invalidStore = await app.post('/store', { name: label, proxy: 'bad' }, signedIn);
    assert.equal(invalidStore.status, 422);
    assert.match(await invalidStore.text(), /请输入店铺名称.*茶 &lt;店&gt;/s);
    assert.equal(
      (
        await app.post(
          '/store',
          { name: label, proxy: '91234567', registered: 'yes', recipient: 'Recipient name' },
          signedIn
        )
      ).status,
      303
    );
    const invalidAmount = await app.post(
      '/payments',
      { amount: '0', submission: randomUUID() },
      signedIn
    );
    assert.equal(invalidAmount.status, 422);
    assert.match(await invalidAmount.text(), /请输入 SGD 0.01/);
    const issued = await app.post(
      '/payments',
      { amount: '12.50', description: '茶 & 点心 <盒>', submission: randomUUID() },
      signedIn
    );
    assert.equal(issued.status, 303);
    const reference = issued.headers.get('location')!.split('/').at(-1);
    const timestamp = new Date('2026-12-19T22:05:00Z');
    await pool.query('UPDATE payments SET created_at = $1 WHERE reference = $2', [
      timestamp,
      reference,
    ]);

    const home = await (await app.get('/', signedIn)).text();
    assert.match(home, /<html lang="zh-Hans-SG"/);
    assert.match(home, /<title>收银/);
    assert.match(home, /店铺设置.*个人资料/s);
    assert.match(home, /茶 &lt;店&gt;.*近期交易.*SGD 12\.50.*茶 &amp; 点心 &lt;盒&gt;.*待收款/s);
    const options = {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Singapore',
    } as const;
    assert.ok(home.includes(new Intl.DateTimeFormat('zh-Hans-SG', options).format(timestamp)));
    const english = await (await app.get('/', session)).text();
    assert.ok(english.includes(new Intl.DateTimeFormat('en-SG', options).format(timestamp)));
  }
);

test.skipIf(!testDatabaseUrl)(
  'payment language changes preserve QR contents and localize actions and errors',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const app = await httpApp(t, repo);
    const english = await app.signIn('shopkeeper');
    const chinese = `${english}; pos_locale=zh-Hans-SG`;
    const owner = (await repo.session(english.split('=')[1]!))!;
    await repo.saveStore(owner, {
      display_name: '茶店',
      proxy_type: 'mobile',
      proxy_value: '+6591234567',
    });
    const payment = (await repo.issue(owner, randomUUID(), 1250, '<订单>'))!;
    const path = `/payments/${payment.reference}`;
    const switchLanguage = await app.post(
      '/language',
      { locale: 'zh-Hans-SG', returnTo: path },
      english
    );
    assert.equal(switchLanguage.headers.get('location'), path);
    assert.equal(responseCookie(switchLanguage, 'pos_locale'), 'pos_locale=zh-Hans-SG');

    const englishHtml = await (await app.get(path, english)).text();
    const chineseHtml = await (await app.get(path, chinese)).text();
    assert.match(
      chineseHtml,
      /&lt;订单&gt;.*使用银行应用扫描二维码，支付 SGD 12\.50.*交易参考编号/s
    );
    const inlineSvg = /<svg xmlns=.*?<\/svg>/s;
    const svg = chineseHtml.match(inlineSvg)?.[0];
    assert.ok(svg);
    assert.equal(svg, englishHtml.match(inlineSvg)?.[0]);
    const png = Buffer.from(
      await (await app.get(`${path}/qr.png?revision=0`, chinese)).arrayBuffer()
    );
    const { data, width, height } = PNG.sync.read(png);
    const qr = jsQR(Uint8ClampedArray.from(data), width, height)?.data;
    assert.ok(qr);
    assert.equal(svg, renderQrSvg(qr, payNowQrLogo));
    assert.equal(paymentReferenceFromPayload(qr), payment.reference);
    assert.match(qr, /0211\+6591234567/);
    assert.match(qr, /540512\.50/);
    for (const session of [
      english,
      chinese,
      ...['ms-SG', 'ta-SG'].map((locale) => `${english}; pos_locale=${locale}`),
    ]) {
      const response = await app.get(`${path}/qr.png?revision=0`, session);
      assert.equal(response.headers.get('content-type'), 'image/png');
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
      const health = await app.get('/healthz', session);
      assert.equal(await health.text(), 'OK');
      assert.equal(health.headers.get('x-pos-build'), 'dev');
    }

    for (const [session, amountMessage, conflictMessage, missingMessage] of [
      [english, /Enter an amount/, /This payment has changed/, /Payment unavailable/],
      [chinese, /请输入 SGD 0.01/, /这笔交易已更改/, /无法查看该交易/],
    ] as const) {
      const invalid = await app.post(`${path}/amount`, { revision: '0', amount: '0' }, session);
      assert.equal(invalid.status, 422);
      assert.match(await invalid.text(), amountMessage);
      const conflict = await app.post(`${path}/receive`, { revision: '1' }, session);
      assert.equal(conflict.status, 409);
      assert.match(await conflict.text(), conflictMessage);
      const missing = await app.get('/payments/AAAAAAAAAZ', session);
      assert.equal(missing.status, 404);
      assert.match(await missing.text(), missingMessage);
    }
    for (const locale of ['ms-SG', 'ta-SG'] as const) {
      const session = `${english}; pos_locale=${locale}`;
      const copy = messages[locale];
      const invalid = await app.post(`${path}/amount`, { revision: '0', amount: '0' }, session);
      assert.equal(invalid.status, 422);
      assert.ok((await invalid.text()).includes(copy.invalidAmount));
      const conflict = await app.post(`${path}/receive`, { revision: '1' }, session);
      assert.equal(conflict.status, 409);
      assert.ok((await conflict.text()).includes(copy.paymentConflict));
      const missing = await app.get('/payments/AAAAAAAAAZ', session);
      assert.equal(missing.status, 404);
      assert.ok((await missing.text()).includes(copy.paymentUnavailable));
    }
    await pool.query(`CREATE FUNCTION refuse_update() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'test failure'; END $$;
    CREATE TRIGGER refuse_update BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION refuse_update();`);
    const failed = await app.post(`${path}/receive`, { revision: '0' }, chinese);
    assert.equal(failed.status, 503);
    assert.match(await failed.text(), /无法确认是否已保存.*重新打开交易/s);
    await pool.query('DROP TRIGGER refuse_update ON payments');
    assert.equal((await app.post(`${path}/receive`, { revision: '0' }, chinese)).status, 303);
    assert.match(await (await app.get(path, chinese)).text(), /已收款.*新加坡时间.*记录收款/s);

    const pending = (await repo.issue(owner, randomUUID(), 100))!;
    const voidPath = `/payments/${pending.reference}/void`;
    const confirm = await (await app.get(voidPath, chinese)).text();
    assert.match(confirm, /确定要作废这笔交易吗.*确认作废/s);
    assert.equal((await app.post(voidPath, { revision: '0' }, chinese)).status, 303);
    assert.match(
      await (await app.get(`/payments/${pending.reference}`, chinese)).text(),
      /已作废.*新加坡时间/s
    );
  }
);

for (const locale of ['ms-SG', 'ta-SG'] as const) {
  test.skipIf(!testDatabaseUrl)(
    `the ${locale} counter stays localized through sign-in, checkout and sign-out`,
    async (t) => {
      const repo = new PosRepository(await testDatabase(t));
      const app = await httpApp(t, repo, '/mock-google', true);
      const copy = messages[locale];
      const browser = await chromium.launch();
      t.onTestFinished(() => browser.close());
      const page = await browser.newPage({ viewport: { width: 320, height: 850 } });
      page.setDefaultTimeout(5000);
      await page.goto(app.origin);
      const menu = page.locator('.language-menu summary');
      await menu.press('Enter');
      await page.getByRole('button', { name: languageNames[locale], exact: true }).press('Enter');
      await page.getByRole('link', { name: copy.googleSignIn }).click();
      await page.getByLabel(copy.storeName, { exact: true }).fill('Kedai தமிழ்');
      await page.getByLabel(copy.recipientName, { exact: true }).fill('Kedai தமிழ்');
      await page.getByLabel(copy.payeeProxy).fill('91234567');
      await page.getByRole('checkbox', { name: copy.confirmProxy }).check();
      await page.getByRole('button', { name: copy.saveStore }).click();
      await page.getByRole('heading', { name: copy.newSale }).waitFor();
      await page
        .context()
        .addCookies([{ name: 'pos_text_size', value: 'larger', url: app.origin }]);
      await page.reload();
      assert.equal(await page.locator('html').getAttribute('lang'), locale);
      assert.equal(await menu.textContent(), languageShort[locale]);
      const toggle = page.locator('.checkout-header-toggle');
      assert.equal(await toggle.locator('.checkout-header-hide').textContent(), copy.hideHeader);
      await toggle.click();
      assert.equal(await page.locator('#checkout-header').getAttribute('open'), null);
      assert.equal(await toggle.locator('.checkout-header-show').textContent(), copy.showHeader);
      await toggle.press('Enter');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
      assert.ok(await page.getByRole('link', { name: copy.footerOpenSource }).isVisible());
      await page.setViewportSize({ width: 850, height: 420 });
      await menu.press('Enter');
      for (const name of Object.values(languageNames)) {
        assert.ok(await page.getByRole('button', { name, exact: true }).isVisible());
      }
      await menu.press('Enter');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 850);

      await page.getByRole('link', { name: copy.storeSettings }).click();
      assert.ok(await page.getByRole('button', { name: copy.createInvite }).isVisible());
      await page.getByRole('link', { name: copy.resetSales }).click();
      assert.ok(await page.getByText(copy.resetWarning('Kedai தமிழ்')).isVisible());
      await page.goto(app.origin);
      await page.locator('.tag-picker summary').click();
      assert.ok(await page.getByRole('textbox', { name: copy.tagSearch }).isVisible());

      await page.locator('html').evaluate((html) => {
        html.dataset.testCounterPage = 'same';
      });
      const amount = page.getByLabel(copy.amount, { exact: true });
      await amount.fill('12.50');
      await page.getByRole('button', { name: copy.generate }).click();
      await page.getByRole('img', { name: copy.scanQr('12.50') }).waitFor();
      await page.getByRole('button', { name: copy.markReceived }).click();
      await page
        .locator('.payment-meta .badge.received')
        .getByText(copy.received, { exact: true })
        .waitFor();
      await page.getByRole('link', { name: copy.newSale }).click();
      await amount.fill('2.50');
      await page.getByRole('radio', { name: copy.paymentMethods.cash }).check();
      await page.getByRole('button', { name: copy.recordCash }).click();
      await page
        .locator('.payment-meta .badge.received')
        .getByText(copy.received, { exact: true })
        .waitFor();
      assert.equal(await page.getByRole('img', { name: copy.scanQr('2.50') }).count(), 0);
      assert.equal(await page.locator('html').getAttribute('data-test-counter-page'), 'same');
      await page.getByRole('link', { name: copy.profile }).click();
      await page.getByRole('button', { name: copy.signOut }).click();
      await page.getByRole('link', { name: copy.googleSignIn }).waitFor();
      assert.equal(await page.locator('html').getAttribute('lang'), locale);
    }
  );
}
