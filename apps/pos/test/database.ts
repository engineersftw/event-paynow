import { randomUUID } from 'node:crypto';
import type { TestContext } from 'node:test';
import { Pool } from 'pg';
import { migrate } from '../src/migrations';

export const testDatabaseUrl = process.env.POS_TEST_DATABASE_URL;

export async function testDatabase(t: TestContext) {
  const schema = `pos_test_${randomUUID().replaceAll('-', '')}`;
  const admin = new Pool({ connectionString: testDatabaseUrl });
  await admin.query(`CREATE SCHEMA "${schema}"`);
  const pool = new Pool({ connectionString: testDatabaseUrl, options: `-c search_path=${schema}` });
  t.after(async () => {
    await pool.end();
    try {
      await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
    } finally {
      await admin.end();
    }
  });
  await migrate(pool);
  return pool;
}
