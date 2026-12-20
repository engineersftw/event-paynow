export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  const { DATABASE_URL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, POS_ORIGIN } = env;
  if (!DATABASE_URL || !GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !POS_ORIGIN) {
    throw new Error('Set DATABASE_URL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and POS_ORIGIN.');
  }
  const url = new URL(POS_ORIGIN);
  if (
    url.origin !== POS_ORIGIN ||
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))
  ) {
    throw new Error('POS_ORIGIN must be an HTTPS origin or a local HTTP origin.');
  }
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT.');
  const sharedShops = env.POS_SHARED_SHOPS || 'false';
  if (sharedShops !== 'true' && sharedShops !== 'false') {
    throw new Error('POS_SHARED_SHOPS must be true or false.');
  }
  return {
    sharedShops: sharedShops === 'true',
    databaseUrl: DATABASE_URL,
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    origin: url.origin,
    port,
    build: env.POS_BUILD || 'dev',
  };
}
