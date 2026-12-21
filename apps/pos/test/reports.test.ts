import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, vi } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

const store = {
  name: 'North counter',
  proxy: '91234567',
  registered: 'yes',
  recipient: 'Recipient name',
};
const issuer = 'https://identity.example';
const dates = 'from=2026-07-06&to=2026-07-06';
const csvHeader =
  'reference,description,amount_sgd,status,billed_at,confirmed_at,created_by,confirmed_by,voided_by,payment_method,tags\r\n';

test.skipIf(!testDatabaseUrl)(
  'reports and CSV include Cash and PayNow using the existing totals and status filters',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const app = await httpApp(t, repo, undefined, true);
    const session = await app.signIn('cashier');
    assert.equal((await app.post('/shops/new', store, session)).status, 303);
    const account = await repo.account(issuer, 'cashier');
    const [shop] = await repo.shops(account);
    assert.ok(shop);
    const cash = await app.post(
      '/payments/cash',
      { shop: shop.id, submission: randomUUID(), amount: '7.50', description: 'Cash order' },
      session
    );
    const paynow = await app.post(
      '/payments',
      { shop: shop.id, submission: randomUUID(), amount: '12.50', description: 'QR order' },
      session
    );
    assert.equal(cash.status, 303);
    assert.equal(paynow.status, 303);
    const other = await repo.createShop(account, {
      display_name: 'Other shop',
      proxy_type: 'mobile',
      proxy_value: '+6591234567',
    });
    await repo.issue({ account, shopId: other.id }, randomUUID(), 300, 'Other shop sale', 'cash');
    await pool.query(
      `UPDATE payments SET created_at = $1,
         received_at = CASE WHEN payment_method = 'cash' THEN $1::timestamptz ELSE received_at END`,
      ['2026-07-06T05:00:00Z']
    );
    const url = `/reports?shop=${shop.id}&${dates}`;
    const page = await (await app.get(url, session)).text();
    assert.match(page, /<dt>Total billed<\/dt><dd>SGD 20\.00/);
    assert.match(page, /<dt>Total confirmed<\/dt><dd>SGD 7\.50/);
    const rows = page.split('</tr>');
    assert.match(rows.find((row) => row.includes('Cash order')) ?? '', /<td>Cash<\/td>/);
    assert.match(rows.find((row) => row.includes('QR order')) ?? '', /<td>PayNow<\/td>/);
    assert.doesNotMatch(page, /Other shop sale/);
    const confirmed = await (await app.get(`${url}&status=confirmed`, session)).text();
    assert.match(confirmed, /Cash order/);
    assert.doesNotMatch(confirmed, /QR order|Other shop sale/);
    assert.match(confirmed, /<dt>Total billed<\/dt><dd>SGD 20\.00/);

    const exportUrl = url.replace('/reports?', '/reports.csv?');
    const csv = await (await app.get(exportUrl, session)).text();
    assert.ok(csv.startsWith(csvHeader));
    assert.match(csv, /,Cash order,7\.50,confirmed,[^\r\n]+,cash,\r\n/);
    assert.match(csv, /,QR order,12\.50,pending,[^\r\n]+,paynow,\r\n/);
    const cashCsv = await (await app.get(`${exportUrl}&status=confirmed`, session)).text();
    assert.match(cashCsv, /Cash order/);
    assert.doesNotMatch(cashCsv, /QR order|Other shop sale/);
  }
);

test.skipIf(!testDatabaseUrl)(
  'reports respect sign-in, the active shop and current membership',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const app = await httpApp(t, repo, undefined, true);
    const owner = await app.signIn('owner');
    const account = await repo.account(issuer, 'owner');
    assert.equal((await app.get('/reports', owner)).headers.get('location'), '/');
    await app.post('/shops/new', store, owner);
    const [north] = await repo.shops(account);
    assert.ok(north);
    const northPath = `/reports?shop=${north.id}&${dates}`;
    const checkout = await (await app.get('/', owner)).text();
    assert.match(checkout, new RegExp(`href="/reports\\?shop=${north.id}"`));
    const sale = (await repo.issue(
      { account, shopId: north.id },
      randomUUID(),
      725,
      'North sale'
    ))!;
    await pool.query(
      "UPDATE payments SET created_at = '2026-07-06T01:00:00Z' WHERE reference = $1",
      [sale.reference]
    );
    const report = await app.get(northPath, owner);
    assert.equal(report.status, 200);
    assert.equal(report.headers.get('cache-control'), 'no-store');
    assert.match(await report.text(), /North sale/);
    assert.match(await (await app.get('/reports', owner)).text(), /<h1 id="report-title">Reports/);
    assert.equal((await app.get(northPath)).status, 401);
    const northCsv = northPath.replace('/reports?', '/reports.csv?');
    assert.equal((await app.get(northCsv)).status, 401);
    assert.equal((await app.get(`/reports.csv?${dates}`, owner)).status, 409);

    const guest = await app.signIn('guest');
    const guestAccount = await repo.account(issuer, 'guest');
    const denied = await app.get(northPath, guest);
    assert.equal(denied.status, 409);
    assert.doesNotMatch(await denied.text(), /North sale|7\.25/);
    assert.equal((await app.get(northCsv, guest)).status, 409);
    await repo.createInvitation(account, north.id, 'report-invite');
    await repo.redeemInvitation(guestAccount, 'report-invite');
    assert.equal((await app.post('/shops/select', { shop: north.id }, guest)).status, 303);
    assert.match(await (await app.get(northPath, guest)).text(), /North sale/);

    await app.post('/shops/new', { ...store, name: 'South counter' }, owner);
    const south = (await repo.shops(account)).find((shop) => shop.id !== north.id)!;
    const otherSale = (await repo.issue(
      { account, shopId: south.id },
      randomUUID(),
      500,
      'South sale'
    ))!;
    await pool.query(
      "UPDATE payments SET created_at = '2026-07-06T01:00:00Z' WHERE reference = $1",
      [otherSale.reference]
    );
    const stale = await app.get(northPath, owner);
    assert.equal(stale.status, 409);
    assert.doesNotMatch(await stale.text(), /North sale|South sale/);
    assert.equal((await app.get(northCsv, owner)).status, 409);
    const southReport = await (await app.get(`/reports?shop=${south.id}&${dates}`, owner)).text();
    assert.match(southReport, /South sale/);
    assert.doesNotMatch(southReport, /North sale/);
    const southCsv = await (await app.get(`/reports.csv?shop=${south.id}&${dates}`, owner)).text();
    assert.match(southCsv, /South sale/);
    assert.doesNotMatch(southCsv, /North sale/);

    assert.equal(await repo.removeMember(account, north.id, guestAccount), 'removed');
    const removed = await app.get(northPath, guest);
    assert.equal(removed.status, 409);
    assert.doesNotMatch(await removed.text(), /North sale|7\.25/);
    assert.equal((await app.get(northCsv, guest)).status, 409);

    const legacy = await httpApp(t, repo);
    assert.equal((await legacy.get(northPath, owner)).status, 404);
    assert.doesNotMatch(await (await legacy.get('/', owner)).text(), /\/reports/);
  }
);

test.skipIf(!testDatabaseUrl)(
  'reports render stable pagination, sort links and localized filters',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const app = await httpApp(t, repo, undefined, true);
    const owner = await app.signIn('owner');
    await app.post('/shops/new', store, owner);
    const account = await repo.account(issuer, 'owner');
    const [shop] = await repo.shops(account);
    assert.ok(shop);
    const example = (await repo.issue({ account, shopId: shop.id }, randomUUID(), 500))!;
    await pool.query(
      `INSERT INTO payments
    (reference, shop_id, submission_id, amount_cents, merchant_name, proxy_type, proxy_value, payload, created_at)
    SELECT 'BBBBBBB' || a || b || c, $1, gen_random_uuid(), 500, merchant_name, proxy_type, proxy_value,
           payload, '2026-07-06T02:00:00Z'
    FROM payments CROSS JOIN unnest(string_to_array('ABCDE', NULL)) a
    CROSS JOIN unnest(string_to_array('ABCDEF', NULL)) b
    CROSS JOIN unnest(string_to_array('ABCDE', NULL)) c WHERE reference = $2`,
      [shop.id, example.reference]
    );
    const url = `/reports?shop=${shop.id}&${dates}`;
    const first = await (await app.get(url, owner)).text();
    assert.equal(first.match(/<tr><td>/g)?.length, 100);
    assert.match(first, /<option value="100" selected>100/);
    assert.match(first, /aria-sort="descending"/);
    assert.match(
      first,
      /<th scope="col">Created by<\/th><th scope="col">Confirmed by<\/th><th scope="col">Voided by<\/th>/
    );
    assert.match(first, /SGD 750\.00/);
    const next = first.match(/href="([^"]+)" rel="next"/)?.[1]?.replaceAll('&amp;', '&');
    assert.ok(next);
    assert.equal((await (await app.get(next, owner)).text()).match(/<tr><td>/g)?.length, 50);

    const canonical = `${url}&status=pending&sort=amount&direction=asc&size=25&page=2`;
    const smaller = await (await app.get(canonical, owner)).text();
    assert.equal(smaller.match(/<tr><td>/g)?.length, 25);
    assert.match(
      smaller,
      /<th scope="col" aria-sort="ascending"><a href="[^"]*status=pending&amp;sort=amount&amp;direction=desc&amp;size=25&amp;page=1"/
    );
    const language = await app.post(
      '/language',
      { locale: 'zh-Hans-SG', returnTo: canonical },
      owner
    );
    assert.equal(language.headers.get('location'), canonical);
    const chinese = await (await app.get(canonical, `${owner}; pos_locale=zh-Hans-SG`)).text();
    assert.match(chinese, /第 2 页，共 6 页/);
    assert.match(chinese, /每页行数|已确认收款总额/);

    const empty = await (await app.get(`${url}&status=voided`, owner)).text();
    assert.match(empty, /No matching transactions/);
    assert.match(empty, /SGD 750\.00/);
    const invalid = await app.get(`${url}&status=unknown`, owner);
    assert.equal(invalid.status, 400);
    assert.match(await invalid.text(), /Choose a valid billing date range/);

    const csvPath = smaller
      .match(/href="(\/reports\.csv\?[^"]+)"[^>]*>Download CSV/)?.[1]
      ?.replaceAll('&amp;', '&');
    assert.ok(csvPath);
    const download = await app.get(csvPath, owner);
    assert.equal(download.status, 200);
    assert.equal(download.headers.get('cache-control'), 'no-store');
    assert.match(download.headers.get('content-type') ?? '', /^text\/csv; charset=utf-8$/i);
    assert.match(
      download.headers.get('content-disposition') ?? '',
      /^attachment; filename="?paynow-report-2026-07-06-to-2026-07-06\.csv"?$/
    );
    const exported = await download.text();
    assert.ok(exported.startsWith(csvHeader));
    const references = exported
      .trimEnd()
      .split('\r\n')
      .slice(1)
      .map((row) => row.split(',')[0]);
    assert.equal(new Set(references).size, 150);
    assert.deepEqual(references, references.toSorted());
    assert.equal(
      await (await app.get(csvPath.replace('status=pending', 'status=voided'), owner)).text(),
      csvHeader
    );

    let resume!: () => void;
    let markClosed!: () => void;
    const paused = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const closed = new Promise<void>((resolve) => {
      markClosed = resolve;
    });
    const original = repo.reportBatches.bind(repo);
    const spy = vi.spyOn(repo, 'reportBatches').mockImplementation(async function* (...args) {
      const batches = original(...args);
      try {
        yield (await batches.next()).value ?? undefined;
        await paused;
        yield* batches;
      } finally {
        await batches.return();
        markClosed();
      }
    });
    try {
      const reader = (await app.get(csvPath, owner)).body!.getReader();
      assert.equal((await reader.read()).done, false);
      assert.ok(pool.totalCount > pool.idleCount);
      await reader.cancel();
    } finally {
      resume();
      await closed;
      spy.mockRestore();
    }
    assert.equal(pool.idleCount, pool.totalCount);
  }
);
