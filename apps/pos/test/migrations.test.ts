import { readFile } from 'node:fs/promises';
import type { Pool } from 'pg';
import { expect, test } from 'vitest';
import { legacySchemaFingerprint, readLegacySchemaFingerprint } from '../src/legacy-schema';
import { migrate } from '../src/migrations';
import { testDatabase, testDatabaseUrl } from './database';

const legacySql = new URL('./fixtures/001_initial.sql', import.meta.url);
const accountId = '10000000-0000-4000-8000-000000000001';
const submissionId = '20000000-0000-4000-8000-000000000001';

async function fingerprint(pool: Pool) {
  const client = await pool.connect();
  try {
    const { rows } = await client.query<{ schema: string }>('SELECT current_schema() AS schema');
    return await readLegacySchemaFingerprint(client, rows[0]!.schema);
  } finally {
    client.release();
  }
}

async function createLegacyDatabase(pool: Pool) {
  await pool.query(await readFile(legacySql, 'utf8'));
  await pool.query(`
    CREATE TABLE pos_migrations (name text PRIMARY KEY);
    INSERT INTO pos_migrations (name) VALUES ('001_initial.sql');
  `);
}

function readJournal(pool: Pool) {
  return pool.query('SELECT hash, created_at FROM __drizzle_migrations ORDER BY id');
}

test.skipIf(!testDatabaseUrl)(
  'applies matching baselines to fresh and legacy schemas, preserves rows, and serializes retries',
  async (t) => {
    const fresh = await testDatabase(t, { applyMigrations: false });
    const legacy = await testDatabase(t, { applyMigrations: false });
    await createLegacyDatabase(legacy);
    await legacy.query(
      "INSERT INTO accounts (id, issuer, subject) VALUES ($1, 'test', 'shopkeeper')",
      [accountId]
    );
    await legacy.query(
      "INSERT INTO stores (owner_id, display_name, proxy_type, proxy_value) VALUES ($1, 'Test Store', 'mobile', '+6591234567')",
      [accountId]
    );
    await legacy.query(
      `INSERT INTO payments
         (reference, owner_id, submission_id, amount_cents, merchant_name, proxy_type, proxy_value, payload)
       VALUES ('TESTSHOPAA', $1, $2, 1250, 'Test Store', 'mobile', '+6591234567', 'fixture')`,
      [accountId, submissionId]
    );
    expect(await fingerprint(legacy)).toBe(legacySchemaFingerprint);
    await Promise.all([migrate(fresh), migrate(fresh), migrate(legacy), migrate(legacy)]);
    await migrate(legacy);
    expect(await fingerprint(fresh)).toBe(legacySchemaFingerprint);

    const freshJournal = await readJournal(fresh);
    expect(freshJournal.rows).toHaveLength(1);
    expect((await readJournal(legacy)).rows).toEqual(freshJournal.rows);
    expect((await legacy.query('SELECT name FROM pos_migrations')).rows).toEqual([
      { name: '001_initial.sql' },
    ]);
    expect(
      (await legacy.query('SELECT reference, amount_cents, status FROM payments')).rows
    ).toEqual([{ reference: 'TESTSHOPAA', amount_cents: 1250, status: 'pending' }]);
    expect((await fresh.query('SELECT reference FROM payments')).rows).toEqual([]);
  }
);

test.skipIf(!testDatabaseUrl)(
  'rejects a legacy marker when the application schema has drifted',
  async (t) => {
    const pool = await testDatabase(t, { applyMigrations: false });
    await createLegacyDatabase(pool);
    await pool.query('ALTER TABLE payments DROP CONSTRAINT payments_check');
    await expect(migrate(pool)).rejects.toThrow('unexpected legacy history or schema');
    expect(
      (await pool.query("SELECT to_regclass('__drizzle_migrations') AS journal")).rows
    ).toEqual([{ journal: null }]);
  }
);

test.skipIf(!testDatabaseUrl)('rejects an incompatible Drizzle journal', async (t) => {
  const pool = await testDatabase(t);
  await pool.query("UPDATE __drizzle_migrations SET hash = 'unexpected'");
  await expect(migrate(pool)).rejects.toThrow('journal does not match');
  expect((await readJournal(pool)).rows).toMatchObject([{ hash: 'unexpected' }]);
});
