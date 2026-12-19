import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate as migrateWithDrizzle } from 'drizzle-orm/node-postgres/migrator';
import type { Pool, PoolClient } from 'pg';
import { legacySchemaFingerprint, readLegacySchemaFingerprint } from './legacy-schema';

const migrationsFolder = fileURLToPath(new URL('../migrations/', import.meta.url));
const migrationsTable = '__drizzle_migrations';
const legacyMigration = '001_initial.sql';
const lock = "hashtext('paynow-pos-migrations')";

async function adoptLegacyBaseline(client: PoolClient, schema: string) {
  const migrations = readMigrationFiles({ migrationsFolder });
  const baseline = migrations[0];
  if (!baseline) throw new Error('The POS Drizzle baseline is missing.');

  const db = drizzle(client);
  const journal = sql`${sql.identifier(schema)}.${sql.identifier(migrationsTable)}`;
  const legacyJournal = sql`${sql.identifier(schema)}.${sql.identifier('pos_migrations')}`;
  const relations = await client.query<{ relname: string }>(
    `SELECT relation.relname
     FROM pg_class AS relation
     JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
     WHERE namespace.nspname = $1 AND relation.relname IN ('__drizzle_migrations', 'pos_migrations')`,
    [schema]
  );
  const names = new Set(relations.rows.map(({ relname }) => relname));
  if (names.has(migrationsTable)) {
    const { rows } = await db.execute<{ hash: string; created_at: string | null }>(
      sql`SELECT hash, created_at FROM ${journal} ORDER BY created_at, id`
    );
    for (const [index, row] of rows.entries()) {
      const migration = migrations[index];
      if (
        !migration ||
        row.hash !== migration.hash ||
        Number(row.created_at) !== migration.folderMillis
      ) {
        throw new Error('The POS Drizzle journal does not match the shipped migrations.');
      }
    }
    if (rows.length > 0) return;
  }

  const fingerprint = await readLegacySchemaFingerprint(client, schema);
  if (!names.has('pos_migrations') && fingerprint === null) return;
  const legacy = names.has('pos_migrations')
    ? await db.execute<{ name: string }>(sql`SELECT name FROM ${legacyJournal}`)
    : undefined;
  if (
    legacy?.rows.length !== 1 ||
    legacy.rows[0]?.name !== legacyMigration ||
    fingerprint !== legacySchemaFingerprint
  ) {
    throw new Error('Cannot adopt the POS Drizzle baseline: unexpected legacy history or schema.');
  }

  await db.transaction(async (tx) => {
    await tx.execute(sql`
      CREATE TABLE IF NOT EXISTS ${journal} (
        id serial PRIMARY KEY,
        hash text NOT NULL,
        created_at bigint
      )`);
    await tx.execute(sql`
      INSERT INTO ${journal} (hash, created_at) VALUES (${baseline.hash}, ${baseline.folderMillis})`);
  });
}

export async function migrate(pool: Pool) {
  const client = await pool.connect();
  let discardClient = true;
  try {
    // The legacy runner uses the transaction-scoped version of the same lock.
    await client.query(`SELECT pg_advisory_lock(${lock})`);
    try {
      const { rows } = await client.query<{ schema: string | null }>(
        'SELECT current_schema() AS schema'
      );
      const schema = rows[0]?.schema;
      if (!schema) throw new Error('No PostgreSQL schema is available for POS migrations.');

      await adoptLegacyBaseline(client, schema);
      await migrateWithDrizzle(drizzle(client), {
        migrationsFolder,
        migrationsSchema: schema,
        migrationsTable,
      });
    } finally {
      await client.query(`SELECT pg_advisory_unlock(${lock})`);
      discardClient = false;
    }
  } finally {
    client.release(discardClient);
  }
}
