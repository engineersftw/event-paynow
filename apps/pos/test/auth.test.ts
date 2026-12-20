import assert from 'node:assert/strict';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

test.skipIf(!testDatabaseUrl)(
  'sign-in binds the callback to one browser attempt and retires expired and signed-out sessions',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const app = await httpApp(t, repo);
    const { attempt, state } = await app.begin();
    assert.equal((await app.get(`/auth/callback?code=owner&state=${state}`)).status, 400);
    assert.equal((await app.get('/auth/callback?code=owner&state=wrong', attempt)).status, 400);
    assert.equal(
      (await app.get(`/auth/callback?code=rejected&state=${state}`, attempt)).status,
      400
    );
    assert.equal((await app.get(`/auth/callback?code=owner&state=${state}`, attempt)).status, 400);

    const first = await app.signIn('owner');
    const second = await app.signIn('owner');
    assert.equal((await pool.query('SELECT id FROM accounts')).rowCount, 1);
    assert.deepEqual((await pool.query('SELECT name, email FROM accounts')).rows, [
      { name: 'User owner', email: 'owner@example.com' },
    ]);
    assert.equal(
      (await app.post('/auth/sign-out', {}, first, 'https://other.example')).status,
      403
    );
    assert.ok(await repo.session(first.split('=')[1]!));
    assert.equal((await app.post('/auth/sign-out', {}, first)).status, 303);
    assert.equal(await repo.session(first.split('=')[1]!), undefined);
    await pool.query("UPDATE sessions SET expires_at = now() - interval '1 second'");
    assert.equal(await repo.session(second.split('=')[1]!), undefined);
    assert.match(await (await app.get('/', second)).text(), /Continue with Google/);
  }
);
