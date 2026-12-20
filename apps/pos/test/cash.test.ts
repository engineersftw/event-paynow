import { randomUUID } from 'node:crypto';
import { expect, test } from 'vitest';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp } from './http';

test.skipIf(!testDatabaseUrl)(
  'records Cash once and keeps the sale bound to its shop',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const app = await httpApp(t, repo, undefined, true);
    const session = await app.signIn('cashier');
    const form = { submission: randomUUID(), amount: '12.50', description: ' Counter order ' };
    expect((await app.post('/payments/cash', form)).status).toBe(401);
    const unconfigured = await app.post('/payments/cash', form, session);
    expect(unconfigured.headers.get('location')).toBe('/');
    expect((await app.get('/', session)).headers.get('location')).toBe('/shops/new');

    const store = {
      name: 'Cash counter',
      proxy: '91234567',
      registered: 'yes',
      recipient: 'Recipient name',
    };
    expect((await app.post('/shops/new', store, session)).status).toBe(303);
    const account = await repo.account('https://identity.example', 'cashier');
    const [shop] = await repo.shops(account);
    const saleForm = { ...form, shop: shop!.id };
    const checkout = { ...saleForm, payment_method: 'cash' };
    const invalidAmount = await app.post(
      '/payments/checkout',
      { ...checkout, amount: '0' },
      session
    );
    expect(invalidAmount.status).toBe(422);
    expect(await invalidAmount.text()).toMatch(/value="cash" checked/);
    const invalidDescription = await app.post(
      '/payments/checkout',
      { ...checkout, description: 'x'.repeat(121) },
      session
    );
    expect(invalidDescription.status).toBe(422);
    expect(await invalidDescription.text()).toMatch(/value="cash" checked/);
    for (const form of [saleForm, { ...saleForm, payment_method: 'card' }]) {
      expect((await app.post('/payments/checkout', form, session)).status).toBe(422);
    }
    const duplicate = new URLSearchParams(checkout);
    duplicate.append('payment_method', 'paynow');
    expect(
      (
        await fetch(`${app.origin}/payments/checkout`, {
          method: 'POST',
          headers: { origin: app.origin, cookie: session },
          body: duplicate,
        })
      ).status
    ).toBe(422);
    expect((await repo.recent({ shopId: shop!.id, account })).length).toBe(0);

    const created = await app.post('/payments/checkout', checkout, session);
    expect(created.status).toBe(303);
    const path = created.headers.get('location')!;
    const [original] = await repo.recent({ shopId: shop!.id, account });
    expect(original).toMatchObject({ payment_method: 'cash', status: 'received', payload: null });
    expect(
      (
        await app.post('/payments/cash', { ...saleForm, description: 'Counter order' }, session)
      ).headers.get('location')
    ).toBe(path);
    expect((await app.post('/payments/cash', { ...saleForm, amount: '13' }, session)).status).toBe(
      409
    );
    expect((await app.post('/payments', saleForm, session)).status).toBe(409);
    expect(
      (await app.post('/payments/checkout', { ...checkout, payment_method: 'paynow' }, session))
        .status
    ).toBe(409);

    const detail = await (await app.get(path, session)).text();
    expect(detail).toContain('Cash received on');
    expect(detail).toContain('Counter order');
    expect(detail).toContain('User cashier');
    expect(detail).not.toMatch(/class="payment-qr"|Mark as received|Edit amount|Void payment/);
    const image = await app.get(`${path}/qr.png`, session);
    expect(image.status).toBe(404);
    expect(image.headers.get('content-type')).not.toMatch(/^image/);
    for (const action of ['receive', 'void', 'amount']) {
      const result = await app.post(
        `${path}/${action}`,
        { shop: shop!.id, revision: '0', amount: '5' },
        session
      );
      expect(result.status).toBe(409);
    }
    expect(await repo.recent({ shopId: shop!.id, account })).toEqual([original]);
    const chinese = await (await app.get(path, `${session}; pos_locale=zh-Hans-SG`)).text();
    expect(chinese).toContain('付款方式 · <strong>现金');
    expect(chinese).toContain('收到现金');

    const outsider = await app.signIn('outsider');
    expect((await app.post('/payments/cash', saleForm, outsider)).status).toBe(409);
    expect(
      (await app.post('/shops/new', { ...store, name: 'Other counter' }, session)).status
    ).toBe(303);
    expect((await app.post('/payments/cash', saleForm, session)).status).toBe(409);
    expect((await pool.query('SELECT reference FROM payments')).rowCount).toBe(1);
  }
);
