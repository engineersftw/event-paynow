import { Pool } from 'pg';
import { loadLocalEnv } from './env';
import { migrate } from './migrations';
import { grantRuntimeAccess } from './runtime-access';

loadLocalEnv();
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('Set DATABASE_URL to the dedicated POS database.');
const pool = new Pool({ connectionString, connectionTimeoutMillis: 5000 });
const runtime = process.env.POS_GRANT_RUNTIME_DATABASE_URL;
try {
  await migrate(pool);
  console.info('POS migrations applied.');
  if (runtime) {
    const runtimePool = new Pool({ connectionString: runtime, connectionTimeoutMillis: 5000 });
    try {
      await grantRuntimeAccess(pool, runtimePool);
      console.info('POS runtime database grants verified.');
    } finally {
      await runtimePool.end();
    }
  }
} finally {
  await pool.end();
}
