import assert from 'node:assert/strict';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

test.skipIf(!testDatabaseUrl)(
  'store setup validates the proxy and isolates settings by signed-in owner',
  async (t) => {
    const repo = new PosRepository(await testDatabase(t));
    const app = await httpApp(t, repo);
    assert.equal((await app.get('/store')).status, 401);
    const alice = await app.signIn('alice');
    const bob = await app.signIn('bob');
    assert.equal((await app.get('/', alice)).headers.get('location'), '/store');
    assert.equal(
      (
        await app.post(
          '/store',
          { name: 'Alice', proxy: 'invalid', registered: 'yes', recipient: 'Recipient name' },
          alice
        )
      ).status,
      422
    );
    assert.equal(
      (await app.post('/store', { name: 'Alice', proxy: '91234567' }, alice)).status,
      422
    );
    assert.equal(
      (
        await app.post(
          '/store',
          { name: 'Alice', proxy: '91234567', registered: 'yes', recipient: 'Recipient name' },
          alice
        )
      ).status,
      303
    );
    assert.match(await (await app.get('/store', alice)).text(), /\+6591234567/);
    assert.doesNotMatch(await (await app.get('/store', bob)).text(), /Alice|91234567/);
    assert.equal(
      (
        await app.post(
          '/store',
          { name: 'Bob', proxy: '201234567A', registered: 'yes', recipient: 'Recipient name' },
          bob
        )
      ).status,
      303
    );
    assert.match(await (await app.get('/store', alice)).text(), /Alice/);
  }
);
