import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { crc16, paymentReferenceFromPayload } from '@event-paynow/paynow-qr';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

test.skipIf(!testDatabaseUrl)(
  'checkout issues one persisted, fixed-amount QR and snapshots the store destination',
  async (t) => {
    const repo = new PosRepository(await testDatabase(t));
    const app = await httpApp(t, repo);
    const session = await app.signIn('owner');
    const outsider = await app.signIn('outsider');
    const owner = await repo.session(session.split('=')[1]!);
    assert.ok(owner);
    const store = (proxy: string) =>
      app.post('/store', { name: 'Shop', proxy, registered: 'yes' }, session);
    await store('91234567');
    for (const amount of ['', '0', '-1', '100000.01', '1.234']) {
      assert.equal(
        (await app.post('/payments', { amount, submission: randomUUID() }, session)).status,
        422
      );
    }
    assert.equal((await repo.recent(owner)).length, 0);
    const form = { amount: '12.50', submission: randomUUID() };
    const first = await app.post('/payments', form, session);
    const path = first.headers.get('location')!;
    assert.equal(first.status, 303);
    assert.equal((await app.post('/payments', form, session)).headers.get('location'), path);
    assert.equal((await app.post('/payments', { ...form, amount: '10' }, session)).status, 409);
    assert.equal((await app.get(path, outsider)).status, 404);
    assert.equal((await app.get(`${path}/qr.png`, outsider)).status, 404);

    const image = await app.get(`${path}/qr.png`, session);
    assert.equal(image.headers.get('content-type'), 'image/png');
    const bytes = Buffer.from(await image.arrayBuffer());
    const { data, width, height } = PNG.sync.read(bytes);
    const payload = jsQR(Uint8ClampedArray.from(data), width, height)?.data;
    assert.ok(payload);
    assert.match(payload, /0211\+6591234567/);
    assert.match(payload, /03010/);
    assert.match(payload, /5303702540512\.50/);
    const reference = path.split('/').at(-1)!;
    assert.equal(paymentReferenceFromPayload(payload), reference);
    assert.ok(payload.includes(`62140110${reference}`));
    assert.equal(payload.slice(-4), crc16(payload.slice(0, -4)));

    await store('201234567A');
    const retry = await app.post('/payments', form, session);
    assert.equal(retry.headers.get('location'), path);
    assert.deepEqual(
      Buffer.from(await (await app.get(`${path}/qr.png`, session)).arrayBuffer()),
      bytes
    );
    await app.post('/payments', { ...form, submission: randomUUID() }, session);
    assert.deepEqual((await repo.recent(owner)).map((payment) => payment.proxy_value).sort(), [
      '+6591234567',
      '201234567A',
    ]);
  }
);
