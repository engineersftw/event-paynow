import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp, responseCookie } from './http';

const token = () => randomBytes(32).toString('base64url');
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

test.skipIf(!testDatabaseUrl)(
  'invite links require membership to issue and are redeemed only once',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const owner = await repo.account('issuer', 'owner');
    const first = await repo.account('issuer', 'first');
    const second = await repo.account('issuer', 'second');
    const shop = await repo.createShop(owner, {
      display_name: 'Shared counter',
      proxy_type: 'mobile',
      proxy_value: '+6591234567',
    });
    const link = token();
    assert.equal(await repo.createInvitation(first, shop.id, link), false);
    assert.equal(await repo.createInvitation(owner, shop.id, link), true);
    const {
      rows: [stored],
    } = await pool.query(
      'SELECT token_hash, extract(epoch FROM expires_at - now()) AS ttl FROM shop_invitations'
    );
    assert.equal(stored.token_hash, digest(link));
    assert.ok(Number(stored.ttl) > 86390 && Number(stored.ttl) <= 86400);
    assert.equal(await repo.redeemInvitation(owner, link), shop.id);
    assert.equal((await repo.invitation(first, link))?.member, false);

    const claims = await Promise.all([
      repo.redeemInvitation(first, link),
      repo.redeemInvitation(second, link),
    ]);
    assert.equal(claims.filter((id) => id === shop.id).length, 1);
    const winner = claims[0] ? first : second;
    const loser = claims[0] ? second : first;
    assert.equal((await repo.shop(winner, shop.id))?.id, shop.id);
    assert.equal(await repo.shop(loser, shop.id), undefined);
    assert.equal(await repo.redeemInvitation(loser, link), undefined);
    assert.equal(await repo.invitation(winner, link), undefined);

    const expired = token();
    assert.equal(await repo.createInvitation(winner, shop.id, expired), true);
    await pool.query('UPDATE shop_invitations SET expires_at = now() WHERE token_hash = $1', [
      digest(expired),
    ]);
    assert.equal(await repo.redeemInvitation(loser, expired), undefined);
    assert.equal(await repo.shop(loser, shop.id), undefined);
  }
);

const details = {
  name: 'Shared counter',
  proxy: '91234567',
  registered: 'yes',
  recipient: 'Recipient name',
};
const issuer = 'https://identity.example';

test.skipIf(!testDatabaseUrl)(
  'signed-in recipients accept explicitly and can invite others',
  async (t) => {
    const repo = new PosRepository(await testDatabase(t));
    const app = await httpApp(t, repo, undefined, true);
    const first = await app.signIn('founder');
    const second = await app.signIn('colleague');
    await app.post('/shops/new', details, first);
    const founder = await repo.account(issuer, 'founder');
    const colleague = await repo.account(issuer, 'colleague');
    const [shop] = await repo.shops(founder);
    assert.ok(shop);
    assert.equal((await app.post('/shop/invite', { shop: shop.id }, second)).status, 409);
    const create = await app.post('/shop/invite', { shop: shop.id }, first);
    assert.equal(create.status, 201);
    const link = (await create.text()).match(/value="([^"]+\/invite\/open\?token=[\w-]{43})"/)?.[1];
    assert.ok(link);
    const value = new URL(link).searchParams.get('token')!;
    assert.equal((await app.get('/invite/open', second)).status, 200);
    const byQuery = await app.get(`/invite/open?token=${value}`, second);
    assert.equal(byQuery.status, 200);
    assert.equal(byQuery.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(responseCookie(byQuery, 'pos_invite'), `pos_invite=${value}`);
    const preview = await byQuery.text();
    // Crawlers such as Telegram's follow meta refresh and would lose the preview.
    assert.doesNotMatch(preview, /http-equiv="refresh"/);
    assert.match(preview, /<script nonce="[\w-]+">location.replace\('\/invite'\);<\/script>/);
    assert.match(preview, /<a class="button" href="\/invite">Continue to the invitation<\/a>/);
    assert.match(
      preview,
      /property="og:title" content="You are invited to join a shop · PayNow POS"/
    );
    assert.match(preview, /property="og:url" content="[^"?#]+\/invite\/open"/);
    assert.match(preview, /property="og:image" content="[^"]+\.(png|jpg|webp)"/);
    assert.match(preview, /name="twitter:card" content="summary_large_image"/);
    assert.ok(!preview.includes(value));
    assert.ok(!preview.includes('Shared counter'));
    // A crawler without cookies gets the same page and does not use the invitation.
    for (let attempt = 0; attempt < 2; attempt++) {
      assert.equal((await app.get(`/invite/open?token=${value}`)).status, 200);
    }
    assert.equal((await repo.invitation(colleague, value))?.member, false);
    // The preview's canonical address (no token) must carry the tags too, as some crawlers follow it.
    for (const bare of ['/invite/open', '/invite/open?token=short']) {
      const html = await (await app.get(bare, second)).text();
      assert.match(
        html,
        /property="og:title" content="You are invited to join a shop · PayNow POS"/
      );
      assert.match(html, /<link rel="canonical" href="[^"?#]+\/invite\/open">/);
    }
    assert.equal(
      (await app.post('/invite/open', { token: value }, second, 'https://outside.test')).status,
      403
    );
    const open = await app.post('/invite/open', { token: value }, second);
    assert.equal(open.headers.get('location'), '/invite');
    const pending = responseCookie(open, 'pos_invite');
    assert.ok(pending);
    const cookies = `${second}; ${pending}`;
    assert.match(await (await app.get('/invite', cookies)).text(), /Shared counter/);
    assert.equal(await repo.shop(colleague, shop.id), undefined);
    assert.equal(
      (await app.post('/invite/accept', {}, cookies, 'https://outside.test')).status,
      403
    );
    assert.equal(
      (
        await app.post('/language', { locale: 'en-SG', returnTo: 'https://outside.test' }, cookies)
      ).headers.get('location'),
      '/'
    );
    assert.equal((await app.post('/invite/accept', {}, cookies)).headers.get('location'), '/');
    assert.equal((await app.post('/invite/accept', {}, cookies)).status, 404);
    assert.equal((await repo.shop(colleague, shop.id))?.id, shop.id);
    assert.equal((await app.post('/shop/invite', { shop: shop.id }, second)).status, 201);
  }
);

test.skipIf(!testDatabaseUrl)(
  'a colleague joins through Google sign-in and records receipt in the bilingual counter',
  async (t) => {
    const repo = new PosRepository(await testDatabase(t));
    const app = await httpApp(t, repo, '/mock-google', true);
    const founder = await app.signIn('founder');
    const colleague = await repo.account(issuer, 'counter-owner');
    const other = await repo.createShop(colleague, {
      display_name: 'Private counter',
      proxy_type: 'mobile',
      proxy_value: '+6598765432',
    });
    const separateSale = await repo.issue(
      { account: colleague, shopId: other.id },
      randomUUID(),
      990
    );
    assert.ok(separateSale);
    const browser = await chromium.launch();
    try {
      assert.equal((await app.post('/shops/new', details, founder)).status, 303);
      const ownerId = await repo.account(issuer, 'founder');
      const [shop] = await repo.shops(ownerId);
      assert.ok(shop);
      const sale = await app.post(
        '/payments',
        { shop: shop.id, submission: randomUUID(), amount: '12.50' },
        founder
      );
      assert.equal(sale.status, 303);
      const salePath = sale.headers.get('location')!;
      const invite = await app.post('/shop/invite', { shop: shop.id }, founder);
      const link = (await invite.text()).match(
        /value="([^"]+\/invite\/open\?token=[\w-]{43})"/
      )?.[1];
      assert.ok(link);
      const inviteToken = new URL(link).searchParams.get('token')!;

      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      page.setDefaultTimeout(8000);
      await page.goto(link);
      const signIn = page.getByRole('link', { name: 'Continue with Google' });
      await signIn.waitFor();
      assert.equal(page.url(), `${app.origin}/invite`);
      // Opening the bare address again (reload or back) keeps going to the invitation.
      await page.goto(`${app.origin}/invite/open`);
      await signIn.waitFor();
      assert.equal(page.url(), `${app.origin}/invite`);
      // A link issued before the token moved to the query string still works.
      const legacy = await browser.newPage();
      legacy.setDefaultTimeout(8000);
      await legacy.goto(`${app.origin}/invite/open#${inviteToken}`);
      await legacy.getByRole('link', { name: 'Continue with Google' }).waitFor();
      assert.equal(legacy.url(), `${app.origin}/invite`);
      await legacy.close();
      const stranger = await browser.newPage();
      stranger.setDefaultTimeout(8000);
      await stranger.goto(`${app.origin}/invite/open`);
      await stranger.locator('#invite-invalid').waitFor({ state: 'visible' });
      await stranger.close();
      await signIn.click();
      await page.getByRole('heading', { name: details.name }).waitFor();
      assert.equal(page.url(), `${app.origin}/invite`);
      assert.equal(await repo.shop(colleague, shop.id), undefined);
      await page.locator('.language-menu summary').click();
      await page.getByRole('button', { name: '简体中文' }).click();
      await page.getByRole('button', { name: '接受邀请' }).click();
      await page.locator('.active-shop', { hasText: 'Shared counter' }).waitFor();
      assert.equal(await page.getByRole('link', { name: /SGD 9.90/ }).count(), 0);
      await page.getByRole('link', { name: /SGD 12.50/ }).click();
      await page.getByRole('img', { name: /支付 SGD 12.50/ }).waitFor();
      await page.getByRole('button', { name: '标记为已收款' }).click();
      await page.getByText('已收款', { exact: true }).waitFor();
      await page.locator('.language-menu summary').click();
      await page.getByRole('button', { name: 'English' }).click();
      await page.getByText('Received', { exact: true }).waitFor();
      const recorded = await repo.payment(
        { account: colleague, shopId: shop.id },
        salePath.split('/').at(-1)!
      );
      assert.equal(recorded?.received_by, colleague);
      assert.equal((await app.get(`/payments/${separateSale.reference}`, founder)).status, 404);
    } finally {
      await browser.close();
    }
  }
);
