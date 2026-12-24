import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { test } from 'vitest';
import { PosRepository } from '../src/repository';
import { grantRuntimeAccess } from '../src/runtime-access';
import { testDatabase, testDatabaseUrl } from './database';
import { fakeS3 } from './fake-s3';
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
      await runtime.query('DELETE FROM shop_members WHERE false');
      await runtime.query('DELETE FROM payments WHERE false');
      await assert.rejects(runtime.query('DELETE FROM stores WHERE false'), { code: '42501' });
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
              recipient: 'Recipient name',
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
      const token = (await invitation.text()).match(/\/invite\/open\?token=([\w-]{43})/)?.[1];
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

test.skipIf(!testDatabaseUrl)(
  'resets sales and removes shopkeepers under the runtime grants',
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
      await grantRuntimeAccess(admin, runtime);
      const repo = new PosRepository(runtime);
      const s3 = await fakeS3(t);
      const app = await httpApp(t, repo, undefined, true, s3.storage);
      const session = await app.signIn('rollout-shared');
      const store = {
        name: 'Rollout shop',
        proxy: '91234567',
        registered: 'yes',
        recipient: 'Recipient name',
      };
      assert.equal((await app.post('/shops/new', store, session)).status, 303);
      const shop = (await admin.query('SELECT id FROM stores')).rows[0].id;
      const sale = await app.post(
        '/payments',
        { shop, submission: randomUUID(), amount: '5.00' },
        session
      );
      assert.equal(sale.status, 303);
      assert.equal((await admin.query('SELECT 1 FROM payments')).rowCount, 1);
      const reference = sale.headers.get('location')!.split('/').at(-1)!;
      const tag = randomUUID();
      await runtime.query('INSERT INTO shop_tags VALUES ($1, $2, $3, $4)', [
        shop,
        tag,
        'tea',
        'Tea',
      ]);
      await runtime.query('INSERT INTO payment_tags VALUES ($1, $2, $3)', [shop, reference, tag]);
      const operator = await repo.account('https://identity.example', 'rollout-shared');
      const secondShop = await repo.createShop(operator, {
        display_name: 'Temporary shop',
        proxy_type: 'mobile',
        proxy_value: '+6591234567',
      });
      const otherTag = randomUUID();
      await runtime.query('INSERT INTO shop_tags VALUES ($1, $2, $3, $4)', [
        secondShop.id,
        otherTag,
        'tea',
        'Tea',
      ]);
      await assert.rejects(
        runtime.query('INSERT INTO payment_tags VALUES ($1, $2, $3)', [shop, reference, otherTag]),
        { constraint: 'payment_tags_tag_fkey' }
      );
      await assert.rejects(
        runtime.query('INSERT INTO payment_tags VALUES ($1, $2, $3)', [
          secondShop.id,
          reference,
          otherTag,
        ]),
        { constraint: 'payment_tags_payment_fkey' }
      );
      // Store settings tags: add, rename, collide, delete, all under the restricted login.
      assert.equal((await app.post('/store/tags', { shop, name: 'Gift' }, session)).status, 303);
      const gift = (
        await admin.query('SELECT id FROM shop_tags WHERE shop_id = $1 AND key = $2', [
          shop,
          'gift',
        ])
      ).rows[0].id;
      assert.equal(
        (await app.post(`/store/tags/${gift}`, { shop, name: 'Gifts' }, session)).status,
        303
      );
      assert.equal(
        (await app.post(`/store/tags/${gift}`, { shop, name: 'TEA' }, session)).status,
        422
      );
      assert.equal(
        (await admin.query('SELECT label FROM shop_tags WHERE id = $1', [gift])).rows[0].label,
        'Gifts'
      );
      assert.equal((await app.post(`/store/tags/${gift}/delete`, { shop }, session)).status, 303);
      assert.equal(
        (await admin.query('SELECT 1 FROM shop_tags WHERE id = $1', [gift])).rowCount,
        0
      );
      // Photos: add, replace, remove and add again under the restricted login.
      // The runtime login may read the feature switches but never change them.
      const access = await admin.query(
        `SELECT has_table_privilege($1, 'shop_features', 'SELECT') AS read,
                has_table_privilege($1, 'shop_features', 'INSERT') AS write`,
        [role]
      );
      assert.deepEqual(access.rows[0], { read: true, write: false });
      const image = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3]);
      const photoUrl = `/payments/${reference}/photo`;
      const attach = () =>
        app.upload(
          photoUrl,
          { shop },
          { bytes: image, name: 'a.jpg', type: 'image/jpeg' },
          session
        );
      // Off until the operator's data patch (done here as the database owner) switches it on.
      assert.equal((await attach()).status, 404);
      await admin.query("INSERT INTO shop_features VALUES ($1, 'photo_upload', true)", [shop]);
      assert.equal((await attach()).status, 303);
      assert.equal((await attach()).status, 303);
      assert.equal(s3.objects.size, 1);
      assert.equal((await app.post(`${photoUrl}/remove`, { shop }, session)).status, 303);
      assert.equal(s3.objects.size, 0);
      assert.equal((await attach()).status, 303);
      assert.equal((await runtime.query('SELECT 1 FROM payment_photos')).rowCount, 1);
      const reset = await app.post('/store/reset', { shop, confirm: 'Rollout shop' }, session);
      assert.equal(reset.status, 303);
      assert.equal((await admin.query('SELECT 1 FROM payments')).rowCount, 0);
      assert.equal((await runtime.query('SELECT 1 FROM payment_tags')).rowCount, 0);
      assert.equal((await runtime.query('SELECT 1 FROM payment_photos')).rowCount, 0);
      assert.equal(s3.objects.size, 0);
      assert.equal(
        (await runtime.query('SELECT 1 FROM shop_tags WHERE shop_id = $1', [shop])).rowCount,
        1
      );

      await admin.query('DELETE FROM shop_tags WHERE shop_id = $1', [secondShop.id]);
      await admin.query('DELETE FROM shop_members WHERE shop_id = $1', [secondShop.id]);
      await admin.query('DELETE FROM stores WHERE id = $1', [secondShop.id]);
      const other = await repo.account('https://identity.example', 'rollout-other');
      await admin.query('INSERT INTO shop_members (shop_id, account_id) VALUES ($1, $2)', [
        shop,
        other,
      ]);
      const removal = await app.post(`/store/members/${other}/remove`, { shop }, session);
      assert.equal(removal.status, 303);
      assert.equal((await admin.query('SELECT 1 FROM shop_members')).rowCount, 1);

      // Every other write and read route also works with the restricted login.
      const issue = async (extra: Record<string, string> = {}) =>
        (
          await app.post(
            '/payments',
            { shop, submission: randomUUID(), amount: '6.00', ...extra },
            session
          )
        ).headers.get('location')!;
      const edited = await issue();
      assert.equal(
        (await app.post(`${edited}/amount`, { shop, revision: '0', amount: '7.00' }, session))
          .status,
        303
      );
      assert.equal(
        (await app.post(`${edited}/receive`, { shop, revision: '1' }, session)).status,
        303
      );
      const voided = await issue();
      assert.equal(
        (await app.post(`${voided}/void`, { shop, revision: '0' }, session)).status,
        303
      );
      const cash = await app.post(
        '/payments/checkout',
        { shop, submission: randomUUID(), amount: '2.00', payment_method: 'cash' },
        session
      );
      assert.equal(cash.status, 303);
      assert.equal((await app.post('/store/status', { shop, active: 'no' }, session)).status, 303);
      assert.equal((await app.post('/store/status', { shop, active: 'yes' }, session)).status, 303);
      assert.equal(
        (await app.post('/store', { ...store, name: 'Renamed shop', shop }, session)).status,
        303
      );
      assert.equal(
        (await app.post('/shops/new', { ...store, name: 'Second' }, session)).status,
        303
      );
      assert.equal((await app.post('/shops/select', { shop }, session)).status, 303);
      const today = new Date().toISOString().slice(0, 10);
      const range = `from=${today}&to=${today}`;
      assert.equal((await app.get(`/reports?shop=${shop}&${range}`, session)).status, 200);
      const csv = await app.get(`/reports.csv?shop=${shop}&${range}`, session);
      assert.equal(csv.status, 200);
      assert.match(await csv.text(), /reference,description/);
      assert.equal((await app.get('/store', session)).status, 200);
      assert.equal((await app.get('/profile', session)).status, 200);
    } finally {
      await runtime.end();
    }
  }
);
