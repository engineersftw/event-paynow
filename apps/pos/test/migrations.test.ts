import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import type { Pool } from 'pg';
import { expect, test } from 'vitest';
import { legacySchemaFingerprint, readLegacySchemaFingerprint } from '../src/legacy-schema';
import { migrate } from '../src/migrations';
import { testDatabase, testDatabaseUrl } from './database';

const legacySql = new URL('./fixtures/001_initial.sql', import.meta.url);
const migrationsFolder = fileURLToPath(new URL('../migrations/', import.meta.url));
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
    expect(await fingerprint(legacy)).toEqual(await fingerprint(fresh));

    const freshJournal = await readJournal(fresh);
    expect(freshJournal.rows).toHaveLength(readMigrationFiles({ migrationsFolder }).length);
    expect((await readJournal(legacy)).rows).toEqual(freshJournal.rows);
    expect((await legacy.query('SELECT name FROM pos_migrations')).rows).toEqual([
      { name: '001_initial.sql' },
    ]);
    expect(
      (await legacy.query('SELECT reference, amount_cents, status FROM payments')).rows
    ).toEqual([{ reference: 'TESTSHOPAA', amount_cents: 1250, status: 'pending' }]);
    expect((await fresh.query('SELECT reference FROM payments')).rows).toEqual([]);
    // Shops from before the recipient name existed have none and stay active.
    expect((await legacy.query('SELECT recipient_name, is_active FROM stores')).rows).toEqual([
      { recipient_name: null, is_active: true },
    ]);
    // Existing rows keep unknown profile data and join dates; new rows get a join date.
    expect(
      (
        await legacy.query(
          'SELECT a.name, a.email, m.joined_at FROM accounts a JOIN shop_members m ON m.account_id = a.id'
        )
      ).rows
    ).toEqual([{ name: null, email: null, joined_at: null }]);
    expect((await legacy.query('SELECT shop_id, account_id FROM shop_members')).rows).toEqual(
      (await legacy.query('SELECT shop_id, owner_id AS account_id FROM payments')).rows
    );
  }
);

test.skipIf(!testDatabaseUrl)(
  'upgrades the Drizzle baseline without changing saved payments',
  async (t) => {
    const pool = await testDatabase(t, { applyMigrations: false });
    const [baseline, paymentManagement] = readMigrationFiles({ migrationsFolder });
    for (const statement of baseline!.sql) await pool.query(statement);
    await pool.query(
      `CREATE TABLE __drizzle_migrations (id serial PRIMARY KEY, hash text NOT NULL, created_at bigint)`
    );
    await pool.query('INSERT INTO __drizzle_migrations (hash, created_at) VALUES ($1, $2)', [
      baseline!.hash,
      baseline!.folderMillis,
    ]);
    await pool.query("INSERT INTO accounts VALUES ($1, 'test', 'shopkeeper')", [accountId]);
    await pool.query("INSERT INTO stores VALUES ($1, 'Test Store', 'mobile', '+6591234567')", [
      accountId,
    ]);
    await pool.query(
      `INSERT INTO payments (reference, owner_id, submission_id, amount_cents, merchant_name,
       proxy_type, proxy_value, payload, status, received_by, received_at) VALUES
       ('TESTSHOPAA', $1, $2, 1250, 'Test Store', 'mobile', '+6591234567', 'pending qr', 'pending', NULL, NULL),
       ('TESTSHOPAB', $1, $3, 700, 'Test Store', 'mobile', '+6591234567', 'received qr', 'received', $1, now())`,
      [accountId, submissionId, '20000000-0000-4000-8000-000000000002']
    );
    for (const statement of paymentManagement!.sql) await pool.query(statement);
    await pool.query('INSERT INTO __drizzle_migrations (hash, created_at) VALUES ($1, $2)', [
      paymentManagement!.hash,
      paymentManagement!.folderMillis,
    ]);
    await pool.query(
      "UPDATE payments SET description = 'Legacy sale' WHERE reference = 'TESTSHOPAB'"
    );
    const originals = await pool.query('SELECT * FROM payments ORDER BY reference');

    await migrate(pool);
    await migrate(pool);

    const {
      rows: [shop],
    } = await pool.query('SELECT id FROM stores');
    expect((await pool.query('SELECT * FROM payments ORDER BY reference')).rows).toEqual(
      originals.rows.map((row) => ({
        ...row,
        shop_id: shop.id,
        // Sales made before creators were recorded keep them unknown.
        created_by: null,
        voided_by: null,
        payment_method: 'paynow',
        // Sales made before the recipient name existed keep none.
        recipient_name: null,
        submitted_details: null,
      }))
    );
    await expect(
      pool.query("UPDATE payments SET status = 'voided' WHERE reference = 'TESTSHOPAA'")
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      pool.query("UPDATE payments SET voided_at = now() WHERE reference = 'TESTSHOPAB'")
    ).rejects.toMatchObject({ code: '23514' });
    for (const fields of [
      "payment_method = 'cash', payload = NULL",
      "payment_method = 'card'",
      'payload = NULL',
    ]) {
      await expect(
        pool.query(`UPDATE payments SET ${fields} WHERE reference = 'TESTSHOPAA'`)
      ).rejects.toMatchObject({ constraint: 'payments_method_check' });
    }
  }
);

test.skipIf(!testDatabaseUrl)(
  'maps writes made by the serving legacy app after migration',
  async (t) => {
    const pool = await testDatabase(t);
    await pool.query("INSERT INTO accounts VALUES ($1, 'test', 'shopkeeper')", [accountId]);
    await pool.query("INSERT INTO sessions VALUES ('legacy', $1, now() + interval '1 hour')", [
      accountId,
    ]);
    await pool.query(
      `INSERT INTO stores (owner_id, display_name, proxy_type, proxy_value)
     VALUES ($1, 'Legacy writer', 'mobile', '+6591234567')
     ON CONFLICT (owner_id) DO UPDATE SET display_name = EXCLUDED.display_name`,
      [accountId]
    );
    await pool.query(
      `INSERT INTO payments
       (reference, owner_id, submission_id, amount_cents, merchant_name, proxy_type, proxy_value, payload)
     VALUES ('TESTSHOPAA', $1, $2, 1250, 'Legacy writer', 'mobile', '+6591234567', 'fixture')`,
      [accountId, submissionId]
    );
    expect(
      (
        await pool.query(
          'SELECT account_id, reference, payment_method FROM shop_members JOIN payments USING (shop_id)'
        )
      ).rows
    ).toEqual([{ account_id: accountId, reference: 'TESTSHOPAA', payment_method: 'paynow' }]);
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
  await pool.query("UPDATE __drizzle_migrations SET hash = 'unexpected' WHERE id = 1");
  await expect(migrate(pool)).rejects.toThrow('journal does not match');
  expect((await readJournal(pool)).rows[0]).toMatchObject({ hash: 'unexpected' });
});
