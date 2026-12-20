import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'vitest';
import { parseReportQuery } from '../src/report';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';

const store = { display_name: 'Shop', proxy_type: 'mobile', proxy_value: '+6591234567' } as const;
const day = { from: '2026-07-06', to: '2026-07-06' };

test.skipIf(!testDatabaseUrl)(
  'shop reports include Singapore billing dates and current amounts',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const account = await repo.account('issuer', 'owner');
    const shop = await repo.createShop(account, store);
    const other = await repo.createShop(account, { ...store, display_name: 'Other shop' });
    const token = 'report-session';
    await repo.saveSession(token, account, new Date(Date.now() + 60_000));
    await repo.selectShop(token, shop.id);
    const scope = { shopId: shop.id, account };
    async function issue(amount: number, billed: string, paymentScope = scope) {
      const row = (await repo.issue(paymentScope, randomUUID(), amount))!;
      await pool.query('UPDATE payments SET created_at = $1 WHERE reference = $2', [
        billed,
        row.reference,
      ]);
      return row;
    }
    const pending = await issue(1250, '2026-07-05T16:00:00Z');
    await repo.editAmount(scope, pending, 1000);
    const confirmed = await issue(725, '2026-07-06T15:59:59.999999Z');
    await repo.receive(scope, confirmed.reference, confirmed.revision);
    await pool.query('UPDATE payments SET received_at = $1 WHERE reference = $2', [
      '2026-07-06T17:00:00Z',
      confirmed.reference,
    ]);
    const voided = await issue(500, '2026-07-06T10:00:00Z');
    await repo.voidPayment(scope, voided.reference, voided.revision);
    await issue(888, '2026-07-05T15:59:59.999999Z');
    await issue(999, '2026-07-06T16:00:00Z');
    await issue(456, '2026-07-06T02:00:00Z', { shopId: other.id, account });

    const report = (await repo.report(token, shop.id, parseReportQuery(day)!))!;
    assert.deepEqual(
      report.rows.map((row) => row.reference),
      [confirmed.reference, voided.reference, pending.reference]
    );
    assert.deepEqual([report.billed, report.confirmed, report.count], [1725n, 725n, 3]);

    const voids = (await repo.report(
      token,
      shop.id,
      parseReportQuery({ ...day, status: 'voided', page: '2' })!
    ))!;
    assert.deepEqual([voids.billed, voids.confirmed, voids.count, voids.page], [1725n, 725n, 1, 1]);
    assert.deepEqual(
      voids.rows.map((row) => row.reference),
      [voided.reference]
    );

    const next = { from: '2026-07-07', to: '2026-07-07' };
    const nextDay = (await repo.report(token, shop.id, parseReportQuery(next)!))!;
    assert.deepEqual([nextDay.billed, nextDay.confirmed, nextDay.count], [999n, 0n, 1]);
    assert.equal(await repo.report(token, other.id, parseReportQuery(day)!), undefined);

    const plan = await pool.query<{ 'QUERY PLAN': string }>(
      `EXPLAIN SELECT reference FROM payments
    WHERE shop_id = $1 AND created_at >= ($2::date::timestamp AT TIME ZONE 'Asia/Singapore')
    AND created_at < (($3::date + 1)::timestamp AT TIME ZONE 'Asia/Singapore')
    ORDER BY created_at DESC, reference DESC LIMIT 100`,
      [shop.id, day.from, day.to]
    );
    assert.match(plan.rows.map((row) => row['QUERY PLAN']).join('\n'), /payments_shop_recent/);
  }
);

test.skipIf(!testDatabaseUrl)(
  'sorting ties and page boundaries keep every transaction once',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const account = await repo.account('issuer', 'owner');
    const shop = await repo.createShop(account, store);
    const token = 'report-session';
    await repo.saveSession(token, account, new Date(Date.now() + 60_000));
    await repo.selectShop(token, shop.id);
    const example = (await repo.issue({ account, shopId: shop.id }, randomUUID(), 500))!;
    await pool.query(
      `INSERT INTO payments
     (reference, shop_id, submission_id, amount_cents, merchant_name, proxy_type, proxy_value, payload, created_at)
     SELECT 'AAAAAAA' || a || b || c, $1, gen_random_uuid(), 500, merchant_name, proxy_type, proxy_value,
            payload, '2026-07-06T02:00:00Z'
     FROM payments CROSS JOIN unnest(string_to_array('ABCDE', NULL)) a
     CROSS JOIN unnest(string_to_array('ABCDEF', NULL)) b
     CROSS JOIN unnest(string_to_array('ABCDE', NULL)) c WHERE reference = $2`,
      [shop.id, example.reference]
    );
    const query = { ...parseReportQuery({ ...day, sort: 'amount', direction: 'asc' })! };
    const first = (await repo.report(token, shop.id, query))!;
    const second = (await repo.report(token, shop.id, { ...query, page: 2 }))!;
    const references = [...first.rows, ...second.rows].map((row) => row.reference);
    assert.deepEqual([first.rows.length, second.rows.length, first.count], [100, 50, 150]);
    assert.equal(first.billed, second.billed);
    assert.equal(new Set(references).size, 150);
    assert.deepEqual(references, references.toSorted());
  }
);

test.skipIf(!testDatabaseUrl)(
  'report rows carry who created, confirmed and voided each sale',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const ann = await repo.account('issuer', 'ann', { name: 'Ann', email: 'ann@example.com' });
    const bob = await repo.account('issuer', 'bob', { email: 'bob@example.com' });
    const shop = await repo.createShop(ann, store);
    await pool.query('INSERT INTO shop_members (shop_id, account_id) VALUES ($1, $2)', [
      shop.id,
      bob,
    ]);
    const token = 'people-session';
    await repo.saveSession(token, ann, new Date(Date.now() + 60_000));
    await repo.selectShop(token, shop.id);
    const byAnn = { shopId: shop.id, account: ann };
    const byBob = { shopId: shop.id, account: bob };
    const sale = (await repo.issue(byAnn, randomUUID(), 700))!;
    await repo.receive(byBob, sale.reference, sale.revision);
    const gone = (await repo.issue(byBob, randomUUID(), 300))!;
    await repo.voidPayment(byAnn, gone.reference, gone.revision);
    const old = (await repo.issue(byAnn, randomUUID(), 100))!;
    await pool.query('UPDATE payments SET created_by = NULL WHERE reference = $1', [old.reference]);

    const query = parseReportQuery({
      from: '2000-01-01',
      to: '2099-12-31',
      sort: 'reference',
      direction: 'asc',
    })!;
    const report = (await repo.report(token, shop.id, query))!;
    const row = (reference: string) => report.rows.find((r) => r.reference === reference)!;
    assert.deepEqual(
      [row(sale.reference).created_by_name, row(sale.reference).confirmed_by_email],
      ['Ann', 'bob@example.com']
    );
    assert.equal(row(sale.reference).voided_by, null);
    assert.equal(row(gone.reference).voided_by_name, 'Ann');
    assert.equal(row(old.reference).created_by, null);
    // Totals and paging are unchanged by the extra columns.
    assert.deepEqual([report.billed, report.confirmed, report.count], [800n, 700n, 3]);

    const batches: string[] = [];
    for await (const rows of repo.reportBatches(token, shop.id, query)) {
      for (const r of rows ?? []) batches.push(r.reference);
    }
    assert.equal(new Set(batches).size, 3);
  }
);
