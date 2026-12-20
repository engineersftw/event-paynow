import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'vitest';
import { migrate } from '../src/migrations';
import { PosRepository } from '../src/repository';
import { testDatabase, testDatabaseUrl } from './database';

test.skipIf(!testDatabaseUrl)(
  'fresh Postgres enforces ownership, unique payments and status consistency',
  async (t) => {
    const pool = await testDatabase(t);
    await migrate(pool);
    const repo = new PosRepository(pool);
    const owner = await repo.account('issuer', 'store-owner');
    const outsider = await repo.account('issuer', 'other-owner');
    await repo.saveStore(owner, {
      display_name: 'Test store',
      proxy_type: 'mobile',
      proxy_value: '+6591234567',
    });
    const key = randomUUID();
    const [first, second] = await Promise.all([
      repo.issue(owner, key, 1250),
      repo.issue(owner, key, 1250),
    ]);
    assert.ok(first);
    assert.equal(first.reference, second?.reference);
    assert.equal((await repo.recent(owner)).length, 1);
    assert.equal(await repo.payment(outsider, first.reference), undefined);
    assert.equal(await repo.receive(outsider, first.reference, first.revision), undefined);
    await assert.rejects(pool.query("UPDATE payments SET status = 'received'"), { code: '23514' });
    await assert.rejects(
      pool.query("UPDATE payments SET status = 'received', received_at = now(), received_by = $1", [
        randomUUID(),
      ]),
      { code: '23503', constraint: 'payments_received_by_fkey' }
    );
    await assert.rejects(pool.query('INSERT INTO payments SELECT * FROM payments'), {
      code: '23505',
    });
  }
);

test.skipIf(!testDatabaseUrl)(
  'creates Cash as received and keeps one sale for repeated or competing submissions',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const account = await repo.account('issuer', 'cashier');
    const shop = await repo.createShop(account, {
      display_name: 'Cash counter',
      proxy_type: 'mobile',
      proxy_value: '+6591234567',
    });
    const scope = { shopId: shop.id, account };
    const submission = randomUUID();
    const [first, second] = await Promise.all([
      repo.issue(scope, submission, 1250, 'Counter sale', 'cash'),
      repo.issue(scope, submission, 1250, 'Counter sale', 'cash'),
    ]);
    assert.ok(first);
    assert.deepEqual(second, first);
    assert.equal(first.payment_method, 'cash');
    assert.equal(first.status, 'received');
    assert.equal(first.payload, null);
    assert.equal(first.amount_cents, 1250);
    assert.equal(first.description, 'Counter sale');
    assert.equal(first.created_by, account);
    assert.equal(first.received_by, account);
    assert.deepEqual(first.created_at, first.received_at);
    assert.deepEqual(await repo.issue(scope, submission, 1250, 'Counter sale'), first);

    const contested = randomUUID();
    const [cash, paynow] = await Promise.all([
      repo.issue(scope, contested, 750, null, 'cash'),
      repo.issue(scope, contested, 750),
    ]);
    assert.ok(cash);
    assert.deepEqual(cash, paynow);
    assert.equal((await repo.recent(scope)).length, 2);
  }
);

test.skipIf(!testDatabaseUrl)(
  'creates independent shops and scopes shop lookup to members',
  async (t) => {
    const pool = await testDatabase(t);
    const repo = new PosRepository(pool);
    const founder = await repo.account('issuer', 'founder');
    const other = await repo.account('issuer', 'outsider');
    const details = {
      display_name: 'First counter',
      proxy_type: 'mobile',
      proxy_value: '+6591234567',
    } as const;
    const first = await repo.createShop(founder, details);
    const second = await repo.createShop(founder, { ...details, display_name: 'Second counter' });
    assert.notEqual(first.id, second.id);
    assert.deepEqual(await repo.shops(founder), [first, second]);
    assert.equal(await repo.shop(other, first.id), undefined);
    assert.deepEqual(await repo.shops(other), []);
    await assert.rejects(repo.createShop(randomUUID(), { ...details, display_name: 'Orphan' }));
    assert.equal(
      (await pool.query("SELECT id FROM stores WHERE display_name = 'Orphan'")).rowCount,
      0
    );
  }
);

test.skipIf(!testDatabaseUrl)(
  'members can be listed, removed and leave, but the last one stays',
  async (t) => {
    const pool = await testDatabase(t);
    await migrate(pool);
    const repo = new PosRepository(pool);
    const a = await repo.account('issuer', 'a', { name: 'Ann', email: 'ann@example.com' });
    const b = await repo.account('issuer', 'b');
    const c = await repo.account('issuer', 'c');
    const shop = await repo.createShop(a, {
      display_name: 'Team shop',
      proxy_type: 'mobile',
      proxy_value: '+6591234567',
    });
    for (const id of [b, c])
      await pool.query('INSERT INTO shop_members (shop_id, account_id) VALUES ($1, $2)', [
        shop.id,
        id,
      ]);
    // A missing claim must not erase a stored name.
    await repo.account('issuer', 'a');
    const listed = await repo.members(shop.id);
    assert.equal(listed.length, 3);
    assert.deepEqual(
      listed.find((member) => member.id === a),
      { id: a, name: 'Ann', email: 'ann@example.com', joined_at: listed[0]!.joined_at }
    );

    const outsider = await repo.account('issuer', 'outsider');
    assert.equal(await repo.removeMember(outsider, shop.id, b), 'missing');
    assert.equal(await repo.removeMember(a, shop.id, outsider), 'missing');

    const token = await repo
      .saveSession('tok-b', b, new Date(Date.now() + 60_000))
      .then(() => 'tok-b');
    await repo.selectShop(token, shop.id);
    assert.equal(await repo.removeMember(a, shop.id, b), 'removed');
    assert.equal(await repo.shop(b, shop.id), undefined);
    assert.equal((await repo.sessionShop(token))?.active_shop_id, null);

    // Two members left: both try to leave at once, so exactly one succeeds.
    const results = await Promise.all([
      repo.removeMember(a, shop.id, a),
      repo.removeMember(c, shop.id, c),
    ]);
    assert.deepEqual([...results].sort(), ['last', 'removed']);
    assert.equal((await repo.members(shop.id)).length, 1);
  }
);

test.skipIf(!testDatabaseUrl)(
  'a sale records who created and voided it, and a lost race records nobody',
  async (t) => {
    const pool = await testDatabase(t);
    await migrate(pool);
    const repo = new PosRepository(pool);
    const a = await repo.account('issuer', 'a');
    const b = await repo.account('issuer', 'b');
    const shop = await repo.createShop(a, {
      display_name: 'Team shop',
      proxy_type: 'mobile',
      proxy_value: '+6591234567',
    });
    await pool.query('INSERT INTO shop_members (shop_id, account_id) VALUES ($1, $2)', [
      shop.id,
      b,
    ]);
    const byA = { shopId: shop.id, account: a };
    const byB = { shopId: shop.id, account: b };

    const key = randomUUID();
    const sale = await repo.issue(byA, key, 1000);
    assert.equal(sale?.created_by, a);
    assert.equal(sale?.voided_by, null);
    // The same checkout form submitted by someone else returns the first sale untouched.
    assert.equal((await repo.issue(byB, key, 1000))?.created_by, a);

    const voided = await repo.voidPayment(byB, sale!.reference, sale!.revision);
    assert.equal(voided?.voided_by, b);
    assert.equal(voided?.created_by, a);

    const raced = await repo.issue(byA, randomUUID(), 500);
    assert.ok(await repo.receive(byA, raced!.reference, raced!.revision));
    assert.equal(await repo.voidPayment(byB, raced!.reference, raced!.revision), undefined);
    const { rows } = await pool.query('SELECT voided_by FROM payments WHERE reference = $1', [
      raced!.reference,
    ]);
    assert.equal(rows[0].voided_by, null);
  }
);
