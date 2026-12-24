import { Pool } from 'pg';
import { createApp } from './app';
import { readConfig } from './config';
import { loadLocalEnv } from './env';
import { googleIdentity } from './identity';
import { photoStorage } from './photo-storage';
import { PosRepository } from './repository';

loadLocalEnv();
const config = readConfig();
const pool = new Pool({
  connectionString: config.databaseUrl,
  connectionTimeoutMillis: 5000,
  statement_timeout: 5000,
});
pool.on('error', () => console.error('POS database connection failed'));
const app = createApp(
  config.origin,
  new PosRepository(pool),
  googleIdentity(config.origin, config.clientId, config.clientSecret),
  config.sharedShops,
  config.build,
  config.photos && photoStorage(config.photos)
);
const server = app.listen(config.port, () =>
  console.info(`PayNow POS listening on port ${config.port}`)
);
const stop = () =>
  server.close(() => {
    void pool.end();
  });
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
