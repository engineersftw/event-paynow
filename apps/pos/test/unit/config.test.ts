import { describe, expect, it } from 'vitest';
import { readConfig } from '../../src/config';

const env = {
  DATABASE_URL: 'postgresql://pos@localhost/pos',
  GOOGLE_CLIENT_ID: 'test-client',
  GOOGLE_CLIENT_SECRET: 'test-secret',
  POS_ORIGIN: 'https://pos.example.test',
};

describe('POS configuration', () => {
  it('defaults to port 3000 and accepts an explicit port for local development', () => {
    expect(readConfig(env)).toEqual({
      databaseUrl: env.DATABASE_URL,
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      origin: env.POS_ORIGIN,
      port: 3000,
      sharedShops: false,
      build: 'dev',
    });
    expect(readConfig({ ...env, POS_ORIGIN: 'http://127.0.0.1:8080', PORT: '8080' })).toMatchObject(
      {
        origin: 'http://127.0.0.1:8080',
        port: 8080,
      }
    );
  });

  it('reports the release build when one is set', () => {
    expect(readConfig({ ...env, POS_BUILD: 'abc' }).build).toBe('abc');
  });

  it('requires an explicit opt-in for shared shops', () => {
    expect(readConfig({ ...env, POS_SHARED_SHOPS: 'true' }).sharedShops).toBe(true);
    expect(() => readConfig({ ...env, POS_SHARED_SHOPS: 'yes' })).toThrow('POS_SHARED_SHOPS');
  });

  it.each(Object.keys(env))('requires %s', (key) => {
    expect(() => readConfig({ ...env, [key]: undefined })).toThrow('Set DATABASE_URL');
  });

  it.each(['http://pos.example.test', 'https://pos.example.test/checkout'])(
    'rejects an invalid origin %s',
    (origin) => {
      expect(() => readConfig({ ...env, POS_ORIGIN: origin })).toThrow('POS_ORIGIN');
    }
  );

  it.each(['0', '65536', '12.5', 'invalid'])('rejects an invalid port %s', (PORT) => {
    expect(() => readConfig({ ...env, PORT })).toThrow('Invalid PORT');
  });
});
