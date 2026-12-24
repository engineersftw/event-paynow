import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildId } from './build-id.mjs';

const env = process.env;
const generatedConfig = new URL('../.wrangler.pos.generated.json', import.meta.url);

function required(name) {
  const value = env[name];
  if (!value?.trim()) throw new Error(`Set ${name} for the POS release`);
  return value;
}

function poolerUrl(name, certificate) {
  const value = required(name);
  const project = required('POS_SUPABASE_PROJECT_REF');
  const url = URL.parse(value);
  if (
    !url ||
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !/^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname) ||
    url.port !== '5432' ||
    url.pathname !== '/postgres' ||
    !url.username.endsWith(`.${project}`) ||
    !url.password
  ) {
    throw new Error(`${name} must be a Supabase session pooler URL for the POS project`);
  }
  url.search = '';
  url.hash = '';
  url.searchParams.set('sslmode', 'verify-full');
  url.searchParams.set('sslrootcert', certificate);
  return url.href;
}

const photoNames = [
  'POS_PHOTOS_ENDPOINT',
  'POS_PHOTOS_BUCKET',
  'POS_PHOTOS_ACCESS_KEY_ID',
  'POS_PHOTOS_SECRET_ACCESS_KEY',
];

/** Photo storage is optional; setting only some of its values is a configuration mistake. */
function photoSettings() {
  const present = photoNames.filter((name) => env[name]?.trim());
  if (!present.length) return undefined;
  if (present.length < photoNames.length) {
    throw new Error(`Set all of ${photoNames.join(', ')} or none of them`);
  }
  const endpoint = URL.parse(env.POS_PHOTOS_ENDPOINT);
  if (endpoint?.protocol !== 'https:' || endpoint.origin !== env.POS_PHOTOS_ENDPOINT) {
    throw new Error('POS_PHOTOS_ENDPOINT must be an HTTPS origin with no path or trailing slash');
  }
  return Object.fromEntries(photoNames.map((name) => [name, env[name]]));
}

function runtimeSecrets() {
  const photos = photoSettings();
  return {
    DATABASE_URL: poolerUrl('POS_RUNTIME_DATABASE_URL', '/app/supabase-ca.crt'),
    GOOGLE_CLIENT_SECRET: required('GOOGLE_CLIENT_SECRET'),
    ...(photos && {
      POS_PHOTOS_ACCESS_KEY_ID: photos.POS_PHOTOS_ACCESS_KEY_ID,
      POS_PHOTOS_SECRET_ACCESS_KEY: photos.POS_PHOTOS_SECRET_ACCESS_KEY,
    }),
  };
}

switch (process.argv[2]) {
  case 'configure': {
    const origin = required('POS_ORIGIN');
    const url = URL.parse(origin);
    if (url?.protocol !== 'https:' || url.origin !== origin || url.port) {
      throw new Error('POS_ORIGIN must be an HTTPS origin with no port, path, or trailing slash');
    }
    const config = JSON.parse(
      readFileSync(new URL('../wrangler.pos.json', import.meta.url), 'utf8')
    );
    config.routes = [{ pattern: url.hostname, custom_domain: true }];
    const sharedShops = env.POS_SHARED_SHOPS || 'false';
    if (!['true', 'false'].includes(sharedShops))
      throw new Error('Set POS_SHARED_SHOPS to true or false');
    const placement = env.POS_CONTAINER_PLACEMENT || 'current';
    if (!['current', 'apac-se'].includes(placement)) {
      throw new Error('Set POS_CONTAINER_PLACEMENT to current or apac-se');
    }
    config.vars = {
      POS_ORIGIN: origin,
      GOOGLE_CLIENT_ID: required('GOOGLE_CLIENT_ID'),
      POS_SHARED_SHOPS: sharedShops,
      POS_CONTAINER_PLACEMENT: placement,
      POS_BUILD: buildId(env.GITHUB_SHA),
      ...(photoSettings() && {
        POS_PHOTOS_ENDPOINT: env.POS_PHOTOS_ENDPOINT,
        POS_PHOTOS_BUCKET: env.POS_PHOTOS_BUCKET,
      }),
    };
    runtimeSecrets();
    required('CLOUDFLARE_API_TOKEN');
    required('CLOUDFLARE_ACCOUNT_ID');
    writeFileSync(generatedConfig, JSON.stringify(config, null, 2));
    break;
  }
  case 'migrate': {
    const certificate = fileURLToPath(new URL('../supabase-ca.crt', import.meta.url));
    const {
      POS_MIGRATION_DATABASE_URL: _migrationUrl,
      POS_RUNTIME_DATABASE_URL: _runtimeUrl,
      ...migrationEnv
    } = env;
    const result = spawnSync('pnpm', ['--filter', 'paynow-pos', 'migrate'], {
      env: {
        ...migrationEnv,
        DATABASE_URL: poolerUrl('POS_MIGRATION_DATABASE_URL', certificate),
        POS_GRANT_RUNTIME_DATABASE_URL: poolerUrl('POS_RUNTIME_DATABASE_URL', certificate),
      },
      stdio: 'inherit',
    });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
    break;
  }
  case 'secrets':
    writeFileSync(required('POS_WORKER_SECRETS_FILE'), JSON.stringify(runtimeSecrets()), {
      mode: 0o600,
    });
    break;
  default:
    throw new Error('Expected configure, migrate, or secrets');
}
