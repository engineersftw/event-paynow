import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

test.skipIf(!testDatabaseUrl)('shopkeeper completes a sale in a mobile browser', async (t) => {
  const repository = new PosRepository(await testDatabase(t));
  const app = await httpApp(t, repository, '/mock-google');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      javaScriptEnabled: false,
    });
    const qrRequests: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.endsWith('/qr.png')) qrRequests.push(request.url());
    });
    page.setDefaultTimeout(8000);
    await page.goto(app.origin);
    await page.locator('.language-menu summary').click();
    await page.getByRole('button', { name: '简体中文' }).press('Enter');
    await page.getByRole('link', { name: '使用 Google 账号登录' }).click();
    await page.getByRole('heading', { name: '设置店铺' }).waitFor();
    await page.getByLabel('店铺名称').fill('Tanjong Supply');
    await page.getByLabel('向付款人显示的名称').fill('收款名称');
    await page.getByLabel('PayNow 企业注册编号（UEN）或新加坡手机号码').fill('91234567');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: '保存店铺设置' }).click();
    await page.getByRole('heading', { name: '新建交易' }).waitFor();

    const initialAmount = page.getByLabel('金额', { exact: true });
    await initialAmount.fill('12.50');
    await initialAmount.press('Enter');
    const heading = page.getByRole('heading', { name: 'SGD 12.50' });
    await heading.waitFor();
    const url = page.url();
    await page.reload();
    assert.equal(page.url(), url);
    assert.equal(await page.locator('html').getAttribute('lang'), 'zh-Hans-SG');
    const chineseQr = page.getByRole('img', { name: '使用银行应用扫描二维码，支付 SGD 12.50' });
    await chineseQr.evaluate((element) => (element as HTMLImageElement).decode());
    assert.ok(await chineseQr.isVisible());
    const qrSource = await chineseQr.getAttribute('src');
    await page.locator('.language-menu summary').click();
    await page.getByRole('button', { name: 'English' }).click();
    const qr = page.getByRole('img', { name: /Scan with a banking app/ });
    await qr.evaluate((element) => (element as HTMLImageElement).decode());
    assert.equal(page.url(), url);
    assert.equal(await page.locator('html').getAttribute('lang'), 'en-SG');
    assert.equal(await qr.getAttribute('src'), qrSource);
    assert.ok(await qr.isVisible());
    assert.deepEqual(qrRequests, []);
    const screenshot = process.env.POS_TEST_SCREENSHOT;
    if (screenshot) await page.screenshot({ path: screenshot });

    await page.getByRole('button', { name: 'Mark as received' }).click();
    await page.getByText('Recorded by you', { exact: false }).waitFor();
    assert.equal(await qr.count(), 0);
    await page.getByRole('link', { name: 'New sale' }).click();
    assert.equal(await page.getByLabel('Amount').inputValue(), '');
    await page.getByRole('link', { name: /SGD 12.50.*Received/ }).click();
    await page.getByText('Recorded by you', { exact: false }).waitFor();

    await page.getByRole('link', { name: 'New sale' }).click();
    await page.getByLabel('Amount').fill('20.00');
    await page.getByLabel('Description (optional)').fill('Weekend order');
    await page.getByRole('button', { name: 'Generate PayNow QR' }).click();
    await page.getByRole('heading', { name: 'SGD 20.00' }).waitFor();
    await page.getByText('Weekend order', { exact: true }).waitFor();
    const editedUrl = page.url();
    // One form edits the amount and the details.
    await page.getByText('Edit details', { exact: true }).click();
    await page.getByLabel('New amount (SGD)').fill('18.00');
    await page.getByRole('button', { name: 'Save details' }).click();
    await page.getByRole('heading', { name: 'SGD 18.00' }).waitFor();
    assert.equal(page.url(), editedUrl);
    await qr.evaluate((element) => (element as HTMLImageElement).decode());
    await page.getByRole('link', { name: 'Back to checkout' }).click();
    await page.getByRole('link', { name: /SGD 18.00.*Weekend order.*Pending/ }).click();
    await page.getByRole('link', { name: 'Void payment' }).click();
    await page.getByRole('link', { name: 'Keep payment' }).click();
    await page.getByRole('heading', { name: 'SGD 18.00' }).waitFor();
    await page.getByRole('link', { name: 'Void payment' }).click();
    await page.getByRole('button', { name: 'Confirm void' }).click();
    await page.getByText('Voided', { exact: true }).waitFor();
    assert.equal(await qr.count(), 0);
    await page.getByRole('link', { name: 'New sale' }).click();
    await page.getByRole('link', { name: /SGD 12.50.*Received/ }).waitFor();
    assert.equal(await page.getByRole('link', { name: /Weekend order/ }).count(), 0);

    await page.getByLabel('Amount').fill('7.50');
    const description = page.getByLabel('Description (optional)');
    await description.fill('Cash order');
    const paynow = page.getByRole('radio', { name: 'PayNow', exact: true });
    const cash = page.getByRole('radio', { name: 'Cash', exact: true });
    const generate = page.getByRole('button', { name: 'Generate PayNow QR' });
    const recordCash = page.getByRole('button', { name: 'Record cash received' });
    assert.ok(await paynow.isChecked());
    assert.ok(await generate.isVisible());
    assert.equal(await recordCash.count(), 0);
    await paynow.press('ArrowRight');
    assert.ok(await cash.isChecked());
    assert.ok(await recordCash.isVisible());
    assert.equal(await generate.count(), 0);
    await cash.press('ArrowLeft');
    assert.ok(await paynow.isChecked());
    assert.ok(await generate.isVisible());
    assert.equal(await page.getByLabel('Amount').inputValue(), '7.50');
    assert.equal(await description.inputValue(), 'Cash order');
    await page.locator('label[for=method-cash]').click();
    await page.getByRole('button', { name: 'Record cash received' }).click();
    await page.getByRole('heading', { name: 'SGD 7.50' }).waitFor();
    await page.getByText(/Cash received on/).waitFor();
    assert.equal(await qr.count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Mark as received' }).count(), 0);
    await page.getByRole('link', { name: 'New sale' }).click();
    await page.getByRole('link', { name: /SGD 7.50.*Cash.*Received/ }).waitFor();
    assert.deepEqual(qrRequests, []);
  } finally {
    await browser.close();
  }
});
