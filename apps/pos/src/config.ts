const photoNames = [
  'POS_PHOTOS_ENDPOINT',
  'POS_PHOTOS_BUCKET',
  'POS_PHOTOS_ACCESS_KEY_ID',
  'POS_PHOTOS_SECRET_ACCESS_KEY',
] as const;

/** Photo storage is optional, but a partial setup is a mistake worth failing on. */
function readPhotoSettings(env: NodeJS.ProcessEnv) {
  const present = photoNames.filter((name) => env[name]);
  if (!present.length) return undefined;
  if (present.length < photoNames.length) {
    throw new Error(`Set all of ${photoNames.join(', ')} or none of them.`);
  }
  const endpoint = new URL(env.POS_PHOTOS_ENDPOINT!);
  if (
    endpoint.origin !== env.POS_PHOTOS_ENDPOINT ||
    (endpoint.protocol !== 'https:' &&
      !(endpoint.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(endpoint.hostname)))
  ) {
    throw new Error('POS_PHOTOS_ENDPOINT must be an HTTPS origin or a local HTTP origin.');
  }
  return {
    endpoint: endpoint.origin,
    bucket: env.POS_PHOTOS_BUCKET!,
    accessKeyId: env.POS_PHOTOS_ACCESS_KEY_ID!,
    secretAccessKey: env.POS_PHOTOS_SECRET_ACCESS_KEY!,
  };
}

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
    photos: readPhotoSettings(env),
    sharedShops: sharedShops === 'true',
    databaseUrl: DATABASE_URL,
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    origin: url.origin,
    port,
    build: env.POS_BUILD || 'dev',
  };
}
