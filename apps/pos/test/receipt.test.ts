import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

test.skipIf(!testDatabaseUrl)(
  'manual receipt confirmation is owner-only, retryable and preserves the first timestamp',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const app = await httpApp(t, repo);
    const session = await app.signIn('owner');
    const outsider = await app.signIn('outsider');
    const owner = (await repo.session(session.split('=')[1]!))!;
    await repo.saveStore(owner, {
      display_name: 'Shop',
      proxy_type: 'mobile',
      proxy_value: '+6591234567',
    });
    const sale = (await repo.issue(owner, randomUUID(), 1250))!;
    const path = `/payments/${sale.reference}`;
    const revision = { revision: String(sale.revision) };
    const confirm = () => app.post(`${path}/receive`, revision, session);
    assert.equal((await app.post(`${path}/receive`, revision, outsider)).status, 404);

    await pool.query(`CREATE FUNCTION refuse_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'test failure'; END $$;
    CREATE TRIGGER refuse_receipt BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION refuse_receipt();`);
    const failure = await confirm();
    assert.equal(failure.status, 503);
    assert.match(await failure.text(), /could not confirm that your update was saved/);
    assert.equal((await repo.payment(owner, sale.reference))?.status, 'pending');
    await pool.query('DROP TRIGGER refuse_receipt ON payments');

    assert.deepEqual(
      (await Promise.all([confirm(), confirm()])).map(({ status }) => status),
      [303, 303]
    );
    const received = (await repo.payment(owner, sale.reference))!;
    assert.ok(received.received_at);
    assert.equal(received.received_by, owner);
    assert.equal((await confirm()).status, 303);
    assert.equal(
      (await repo.payment(owner, sale.reference))?.received_at?.getTime(),
      received.received_at.getTime()
    );
    const page = await (await app.get(path, session)).text();
    assert.match(page, /Recorded by you/);
    assert.match(page, /New sale/);
    assert.doesNotMatch(page, /payment-qr"|Mark as received/);
    assert.equal((await app.get(`${path}/qr.png`, session)).status, 404);
  }
);
