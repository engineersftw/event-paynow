import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

test.skipIf(!testDatabaseUrl)(
  'void retires the QR and preserves a private record outside recent payments',
  async (t) => {
    const repo = new PosRepository(await testDatabase(t));
    const app = await httpApp(t, repo);
    const session = await app.signIn('owner');
    const outsider = await app.signIn('outsider');
    const owner = (await repo.session(session.split('=')[1]!))!;
    await repo.saveStore(owner, {
      display_name: 'Shop',
      proxy_type: 'mobile',
      proxy_value: '+6591234567',
    });
    const kept = (await repo.issue(owner, randomUUID(), 700))!;
    await repo.receive(owner, kept.reference, kept.revision);
    const form = { amount: '12.50', description: 'Counter sale', submission: randomUUID() };
    const path = (await app.post('/payments', form, session)).headers.get('location')!;
    const reference = path.split('/').at(-1)!;
    const revision = { revision: '0' };
    const confirm = () => app.post(`${path}/void`, revision, session);

    assert.equal((await app.get(`${path}/void`, outsider)).status, 404);
    assert.equal((await app.post(`${path}/void`, revision, outsider)).status, 404);
    assert.equal(
      (await app.post(`${path}/void`, revision, session, 'https://elsewhere.example')).status,
      403
    );
    assert.match(await (await app.get(`${path}/void`, session)).text(), /Confirm void/);
    assert.equal((await repo.payment(owner, reference))?.status, 'pending');
    assert.equal((await confirm()).status, 303);
    const voided = (await repo.payment(owner, reference))!;
    assert.equal(voided.status, 'voided');
    assert.ok(voided.voided_at);
    assert.equal(voided.received_at, null);
    assert.equal((await confirm()).status, 303);
    assert.deepEqual(await repo.payment(owner, reference), voided);
    assert.equal((await app.post('/payments', form, session)).headers.get('location'), path);
    const detail = await (await app.get(path, session)).text();
    assert.match(detail, /Voided/);
    assert.match(detail, /Counter sale/);
    assert.doesNotMatch(detail, /payment-qr"|Mark as received|Edit amount|Void payment/);
    assert.equal((await app.get(path, outsider)).status, 404);
    assert.equal((await app.get(`${path}/qr.png`, session)).status, 404);
    assert.equal((await app.post(`${path}/receive`, revision, session)).status, 409);
    assert.equal(
      (await app.post(`${path}/amount`, { ...revision, amount: '9.00' }, session)).status,
      409
    );
    assert.equal(
      (
        await app.post(
          `/payments/${kept.reference}/amount`,
          { revision: '1', amount: '8.00' },
          session
        )
      ).status,
      409
    );

    for (let index = 0; index < 20; index++) {
      const payment = (await repo.issue(owner, randomUUID(), 100))!;
      await repo.voidPayment(owner, payment.reference, payment.revision);
    }
    const home = await (await app.get('/', session)).text();
    assert.ok(!home.includes(reference));
    assert.ok(home.includes(kept.reference));
    assert.deepEqual(
      (await repo.recent(owner)).map((payment) => payment.reference),
      [kept.reference]
    );
  }
);

test.skipIf(!testDatabaseUrl)(
  'void races with edits and receipt confirmation without overriding the winner',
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

    for (const action of ['amount', 'receive']) {
      const payment = (await repo.issue(owner, randomUUID(), 1250))!;
      const path = `/payments/${payment.reference}`;
      const revision = { revision: '0' };
      const [voidResult, otherResult] = await Promise.all([
        app.post(`${path}/void`, revision, session),
        app.post(`${path}/${action}`, { ...revision, amount: '10.00' }, session),
      ]);
      assert.deepEqual([voidResult.status, otherResult.status].sort(), [303, 409]);
      const saved = (await repo.payment(owner, payment.reference))!;
      assert.equal(saved.revision, 1);
      if (voidResult.status === 303) {
        assert.equal(saved.status, 'voided');
        assert.equal(saved.amount_cents, 1250);
      } else {
        assert.equal(saved.status, action === 'receive' ? 'received' : 'pending');
        assert.equal(saved.amount_cents, action === 'receive' ? 1250 : 1000);
      }
    }
  }
);
