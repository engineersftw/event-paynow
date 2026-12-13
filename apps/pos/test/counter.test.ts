import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

test('shopkeeper completes a sale in a mobile browser', { skip: !testDatabaseUrl }, async (t) => {
  const repository = new PosRepository(await testDatabase(t));
  const app = await httpApp(t, repository, '/mock-google');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(8000);
    await page.goto(app.origin);
    await page.getByRole('link', { name: 'Continue with Google' }).click();
    await page.getByRole('heading', { name: 'Set up your store' }).waitFor();
    await page.getByLabel('Store name').fill('Tanjong Supply');
    await page.getByLabel('PayNow UEN or Singapore mobile number').fill('91234567');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Save store' }).click();
    await page.getByRole('heading', { name: 'New sale' }).waitFor();

    await page.getByLabel('Amount').fill('12.50');
    await page.getByRole('button', { name: 'Generate QR' }).click();
    const heading = page.getByRole('heading', { name: 'SGD 12.50' });
    await heading.waitFor();
    const url = page.url();
    await page.reload();
    assert.equal(page.url(), url);
    const qr = page.getByRole('img', { name: /Scan with a banking app/ });
    await qr.evaluate((element) => (element as HTMLImageElement).decode());
    assert.ok(await qr.isVisible());
    const screenshot = process.env.POS_TEST_SCREENSHOT;
    if (screenshot) await page.screenshot({ path: screenshot });

    await page.getByRole('button', { name: 'Mark as received' }).click();
    await page.getByText('Recorded by you', { exact: false }).waitFor();
    assert.equal(await qr.count(), 0);
    await page.getByRole('link', { name: 'New sale' }).click();
    assert.equal(await page.getByLabel('Amount').inputValue(), '');
    await page.getByRole('link', { name: /SGD 12.50.*Received/ }).click();
    await page.getByText('Recorded by you', { exact: false }).waitFor();
  } finally {
    await browser.close();
  }
});
