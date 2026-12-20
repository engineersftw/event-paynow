import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { grantRuntimeAccess } from '../src/runtime-access';
import { testDatabase, testDatabaseUrl } from './database';
import { httpApp, responseCookie } from './http';

test.skipIf(!testDatabaseUrl)(
  'signs in and issues a payment after migration under the runtime grants',
  async (t) => {
    const admin = await testDatabase(t);
    const {
      rows: [scope],
    } = await admin.query('SELECT current_schema() AS name');
    const role = `pos_runtime_${randomUUID().replaceAll('-', '')}`;
    await admin.query(`CREATE ROLE "${role}"`);
    const runtime = new Pool({
      connectionString: testDatabaseUrl,
      options: `-c search_path=${scope.name} -c role=${role}`,
    });
    try {
      await admin.query(`GRANT USAGE ON SCHEMA "${scope.name}" TO "${role}"`);
      await assert.rejects(runtime.query('SELECT 1 FROM shop_members'), { code: '42501' });
      await assert.rejects(grantRuntimeAccess(admin, admin), /dedicated restricted/);
      await grantRuntimeAccess(admin, runtime);
      await grantRuntimeAccess(admin, runtime);
      await assert.rejects(runtime.query('DELETE FROM shop_members WHERE false'), {
        code: '42501',
      });
      await assert.rejects(
        runtime.query('UPDATE shop_invitations SET expires_at = NOW() WHERE false'),
        {
          code: '42501',
        }
      );
      const app = await httpApp(t, new PosRepository(runtime));
      const session = await app.signIn('rollout-operator');
      assert.equal((await app.get('/', session)).headers.get('location'), '/store');
      assert.equal(
        (
          await app.post(
            '/store',
            {
              name: 'Legacy checkout',
              proxy: '91234567',
              registered: 'yes',
            },
            session
          )
        ).status,
        303
      );
      assert.equal((await app.get('/shops', session)).status, 404);
      assert.equal((await app.post('/shops/new', {}, session)).status, 404);
      const payment = await app.post(
        '/payments',
        { submission: randomUUID(), amount: '12.50' },
        session
      );
      assert.equal(payment.status, 303);
      assert.match(
        await (await app.get(payment.headers.get('location')!, session)).text(),
        /SGD<\/span> 12\.50/
      );
      assert.equal(
        (await admin.query('SELECT * FROM shop_members JOIN payments USING (shop_id)')).rowCount,
        1
      );
      assert.deepEqual(
        (
          await runtime.query(
            "UPDATE payments SET payment_method = 'paynow' RETURNING payment_method"
          )
        ).rows,
        [{ payment_method: 'paynow' }]
      );

      const shared = await httpApp(t, new PosRepository(runtime), undefined, true);
      const owner = await shared.signIn('rollout-operator');
      await shared.get('/', owner);
      const {
        rows: [shop],
      } = await admin.query('SELECT id FROM stores');
      const invitation = await shared.post('/shop/invite', { shop: shop.id }, owner);
      assert.equal(invitation.status, 201);
      const token = (await invitation.text()).match(/\/invite\/open#([\w-]{43})/)?.[1];
      assert.ok(token);
      const member = await shared.signIn('rollout-colleague');
      const pending = await shared.post('/invite/open', { token }, member);
      const cookie = responseCookie(pending, 'pos_invite');
      assert.ok(cookie);
      assert.equal((await shared.post('/invite/accept', {}, `${member}; ${cookie}`)).status, 303);
      assert.equal(
        (
          await shared.post(
            '/payments',
            {
              shop: shop.id,
              submission: randomUUID(),
              amount: '8.50',
            },
            member
          )
        ).status,
        303
      );
    } finally {
      await runtime.end();
      await admin.query(`DROP OWNED BY "${role}"; DROP ROLE "${role}";`);
    }
  }
);
