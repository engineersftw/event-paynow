import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

async function openInvite(t: never, refuseClipboard: boolean) {
  const repo = new PosRepository(await testDatabase(t));
  const app = await httpApp(t, repo, '/mock-google', true);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  await context.addCookies([{ name: 'pos_text_size', value: 'larger', url: app.origin }]);
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: app.origin });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  if (refuseClipboard) {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined });
    });
  }
  await page.goto(app.origin);
  await page.getByRole('link', { name: 'Continue with Google' }).click();
  await page.getByLabel('Store name').fill('Tanjong Supply');
  await page.getByLabel('Name shown to payers').fill('Recipient name');
  await page.getByLabel('PayNow UEN or Singapore mobile number').fill('91234567');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Save store' }).click();
  await page.goto(`${app.origin}/store`);
  const created = page.waitForResponse((r) => r.url().endsWith('/shop/invite'));
  await page.getByRole('button', { name: 'Create invite link' }).click();
  const response = await created;
  return { browser, page, response };
}

test.skipIf(!testDatabaseUrl)('the invite link can be copied with one tap', async (t) => {
  const { browser, page, response } = await openInvite(t as never, false);
  try {
    const policy = response.headers()['content-security-policy'] ?? '';
    assert.match(policy, /script-src 'nonce-[\w-]+'/);
    assert.doesNotMatch(policy, /connect-src/);
    const link = await page.locator('#invite-link').inputValue();
    assert.match(link, /\/invite\/open\?token=[\w-]{43}$/);
    await page.getByRole('button', { name: 'Copy link' }).click();
    await page.getByRole('status').filter({ hasText: 'Copied' }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), link);
    const width = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      view: window.innerWidth,
    }));
    assert.ok(width.scroll <= width.view, JSON.stringify(width));
  } finally {
    await browser.close();
  }
});

test.skipIf(!testDatabaseUrl)('a refused copy selects the link and says so', async (t) => {
  const { browser, page } = await openInvite(t as never, true);
  try {
    await page.getByRole('button', { name: 'Copy link' }).click();
    await page.getByRole('status').filter({ hasText: 'copy it manually' }).waitFor();
    const link = await page.locator('#invite-link').inputValue();
    const selected = await page.evaluate(() => {
      const input = document.getElementById('invite-link') as HTMLInputElement;
      return input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0);
    });
    assert.equal(selected, link);
  } finally {
    await browser.close();
  }
});
