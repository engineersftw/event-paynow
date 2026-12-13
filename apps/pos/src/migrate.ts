import { Pool } from 'pg';
import { loadLocalEnv } from './env';
import { migrate } from './migrations';

loadLocalEnv();
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('Set DATABASE_URL to the dedicated POS database.');
const pool = new Pool({ connectionString });
try {
  await migrate(pool);
  console.info('POS migrations applied.');
} finally {
  await pool.end();
}
