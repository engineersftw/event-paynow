import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'vitest';
import { migrate } from '../src/migrations';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';

test.skipIf(!testDatabaseUrl)(
  'fresh Postgres enforces ownership, unique payments and status consistency',
  async (t) => {
    const pool = await testDatabase(t);
    await migrate(pool);
    const repo = new PosRepository(pool);
    const owner = await repo.account('issuer', 'store-owner');
    const outsider = await repo.account('issuer', 'other-owner');
    await repo.saveStore(owner, {
      display_name: 'Test store',
      proxy_type: 'mobile',
      proxy_value: '+6591234567',
    });
    const key = randomUUID();
    const [first, second] = await Promise.all([
      repo.issue(owner, key, 1250),
      repo.issue(owner, key, 1250),
    ]);
    assert.ok(first);
    assert.equal(first.reference, second?.reference);
    assert.equal((await repo.recent(owner)).length, 1);
    assert.equal(await repo.payment(outsider, first.reference), undefined);
    assert.equal(await repo.receive(outsider, first.reference, first.revision), undefined);
    await assert.rejects(pool.query("UPDATE payments SET status = 'received'"), { code: '23514' });
    await assert.rejects(
      pool.query("UPDATE payments SET status = 'received', received_at = now(), received_by = $1", [
        outsider,
      ]),
      { code: '23514' }
    );
    await assert.rejects(pool.query('INSERT INTO payments SELECT * FROM payments'), {
      code: '23505',
    });
  }
);
