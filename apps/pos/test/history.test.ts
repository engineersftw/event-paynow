import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

test.skipIf(!testDatabaseUrl)(
  'recent payments and the original pending QR survive reload and a new login',
  async (t) => {
    const repo = new PosRepository(await testDatabase(t));
    const app = await httpApp(t, repo);
    const session = await app.signIn('owner');
    const owner = (await repo.session(session.split('=')[1]!))!;
    await repo.saveStore(owner, {
      display_name: 'Shop',
      proxy_type: 'mobile',
      proxy_value: '+6591234567',
    });
    const pending = (await repo.issue(owner, randomUUID(), 1250))!;
    const received = (await repo.issue(owner, randomUUID(), 4200))!;
    await repo.receive(owner, received.reference, received.revision);
    const qrPath = `/payments/${pending.reference}/qr.png`;
    const original = await (await app.get(qrPath, session)).arrayBuffer();
    await app.post('/auth/sign-out', {}, session);
    const nextSession = await app.signIn('owner');
    const history = await (await app.get('/', nextSession)).text();
    assert.match(history, /Recent payments/);
    assert.match(history, new RegExp(pending.reference));
    assert.match(history, new RegExp(received.reference));
    assert.match(history, /Pending/);
    assert.match(history, /Received/);
    assert.match(
      await (await app.get(`/payments/${pending.reference}`, nextSession)).text(),
      /12\.50/
    );
    assert.deepEqual(await (await app.get(qrPath, nextSession)).arrayBuffer(), original);
  }
);
