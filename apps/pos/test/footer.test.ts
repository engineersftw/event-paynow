import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

const store = { name: 'Tea stall', proxy: '91234567', registered: 'yes', recipient: 'Recipient' };
const issuer = 'https://identity.example';

const footers = (html: string) => html.match(/<footer class="site-footer">/g)?.length ?? 0;

test.skipIf(!testDatabaseUrl)('every page ends with one attribution footer', async (t) => {
  const repo = new PosRepository(await testDatabase(t));
  const app = await httpApp(t, repo, undefined, true);
  const session = await app.signIn('founder');
  await app.post('/shops/new', store, session);
  const shop = (await repo.shops(await repo.account(issuer, 'founder')))[0]!;
  await app.post('/shops/select', { shop: shop.id }, session);
  const sale = await app.post(
    '/payments',
    { shop: shop.id, submission: randomUUID(), amount: '5.00' },
    session
  );
  const payment = sale.headers.get('location')!;
  const invite = await app.post('/shop/invite', { shop: shop.id }, session);

  const pages: [string, string | undefined][] = [
    ['/', undefined],
    ['/', session],
    ['/store', session],
    ['/shops', session],
    ['/shops/new', session],
    ['/profile', session],
    [`/reports?shop=${shop.id}`, session],
    [payment, session],
    [`${payment}/void`, session],
    ['/payments/AAAAAAAAAA', session],
  ];
  for (const [path, cookie] of pages) {
    const html = await (await app.get(path, cookie)).text();
    assert.equal(footers(html), 1, `${path} has ${footers(html)} footers`);
    assert.match(
      html,
      /<\/main>\s*(<script[^>]*><\/script>)?<footer class="site-footer">.*<\/footer><\/body>/s,
      path
    );
  }
  assert.equal(invite.status, 201);
  assert.equal(footers(await invite.text()), 1);

  const english = await (await app.get('/', session)).text();
  assert.match(
    english,
    /<span>Built by <a href="https:\/\/linkedin\.com\/in\/miccheng" target="_blank" rel="noopener noreferrer">Michael Cheng<\/a>, Claude Code AI &amp; ChatGPT Codex\.<\/span> <span><a href="https:\/\/github\.com\/engineersftw\/event-paynow" target="_blank" rel="noopener noreferrer">Open Source<\/a> with ❤️\.<\/span>/
  );
  assert.match(
    english,
    /<span class="site-disclaimer">PayNow is a registered trademark of ABS\. This is an independent open-source project, not affiliated with or endorsed by ABS or any bank\.<\/span><\/footer>/
  );
  for (const [locale, wording] of [
    ['zh-Hans-SG', 'PayNow 是 ABS 的注册商标。'],
    ['ms-SG', 'PayNow ialah tanda dagangan berdaftar ABS.'],
    ['ta-SG', 'PayNow என்பது ABS-இன் பதிவு செய்யப்பட்ட வர்த்தக முத்திரை.'],
  ] as const) {
    const html = await (await app.get('/', `${session}; pos_locale=${locale}`)).text();
    assert.equal(html.split(wording).length - 1, 1, locale);
  }
  const chinese = await (await app.get('/', `${session}; pos_locale=zh-Hans-SG`)).text();
  assert.match(chinese, /由 <a [^>]*>Michael Cheng<\/a>、Claude Code AI 与 ChatGPT Codex 打造。/);
  assert.match(chinese, />开源<\/a>，用 ❤️ 制作。/);
});

test.skipIf(!testDatabaseUrl)(
  'the footer fits at 320 px and survives in-place navigation',
  async (t) => {
    const repo = new PosRepository(await testDatabase(t));
    const app = await httpApp(t, repo, '/mock-google', true);
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
      await context.addCookies([{ name: 'pos_text_size', value: 'larger', url: app.origin }]);
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      await page.goto(app.origin);
      await page.getByRole('link', { name: 'Continue with Google' }).click();
      await page.getByLabel('Store name').fill(store.name);
      await page.getByLabel('Name shown to payers').fill(store.recipient);
      await page.getByLabel('PayNow UEN or Singapore mobile number').fill(store.proxy);
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Save store' }).click();
      const footer = page.locator('footer.site-footer');
      await footer.waitFor();
      assert.equal(await footer.count(), 1);

      await page.getByLabel('Amount', { exact: true }).fill('3.20');
      await page.getByRole('button', { name: 'Generate PayNow QR' }).click();
      await page.getByRole('heading', { name: 'SGD 3.20' }).waitFor();
      assert.equal(await footer.count(), 1);
      await page.getByRole('link', { name: 'Back to checkout' }).click();
      await page.getByLabel('Amount', { exact: true }).waitFor();
      assert.equal(await footer.count(), 1);

      const fit = await page.evaluate(() => {
        const box = document.querySelector('footer.site-footer')!.getBoundingClientRect();
        const main = document.querySelector('main')!.getBoundingClientRect();
        return {
          scroll: document.documentElement.scrollWidth,
          view: window.innerWidth,
          below: box.top >= main.bottom - 1,
          inside: box.left >= 0 && box.right <= window.innerWidth,
        };
      });
      assert.ok(fit.scroll <= fit.view, JSON.stringify(fit));
      assert.ok(fit.below && fit.inside, JSON.stringify(fit));

      const links = await footer
        .locator('a')
        .evaluateAll((anchors) =>
          anchors.map((a) => [a.getAttribute('target'), a.getAttribute('rel')])
        );
      assert.deepEqual(links, [
        ['_blank', 'noopener noreferrer'],
        ['_blank', 'noopener noreferrer'],
      ]);
    } finally {
      await browser.close();
    }
  }
);
