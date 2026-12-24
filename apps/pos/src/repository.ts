import { createHash, randomUUID } from 'node:crypto';
import {
  buildPayNowPayload,
  generateRef,
  type ProxyType,
  truncateAnsi,
} from '@engineersftw/sg-payment-qr';
import type { Pool, PoolClient } from 'pg';
import type { PaymentTag, SubmittedDetails } from './payment-tags';
import type { ReportQuery, ReportRow, ShopReport } from './report';
import type { PaymentMethod } from './schema';

export type Store = {
  display_name: string;
  proxy_type: ProxyType;
  proxy_value: string;
  recipient_name?: string | null;
};
export type Shop = Store & { id: string; is_active: boolean };
export type Person = { name: string | null; email: string | null };
export type Member = {
  id: string;
  name: string | null;
  email: string | null;
  joined_at: Date | null;
};
type Scope = string | { shopId: string; account: string };
const shopOf = (scope: Scope) =>
  typeof scope === 'string' ? '(SELECT id FROM stores WHERE owner_id = $1)' : '$1';
const scopeColumn = (scope: Scope) => (typeof scope === 'string' ? 'owner_id' : 'shop_id');
const scopeId = (scope: Scope) => (typeof scope === 'string' ? scope : scope.shopId);
const actor = (scope: Scope) => (typeof scope === 'string' ? scope : scope.account);
export type Payment = {
  reference: string;
  owner_id: string | null;
  shop_id: string;
  submission_id: string;
  amount_cents: number;
  original_amount_cents: number | null;
  description: string | null;
  submitted_details: SubmittedDetails | null;
  tags?: string[];
  revision: number;
  merchant_name: string;
  recipient_name: string | null;
  proxy_type: ProxyType;
  proxy_value: string;
  created_at: Date;
  received_at: Date | null;
  received_by: string | null;
  voided_at: Date | null;
  created_by: string | null;
  voided_by: string | null;
} & (
  | { payment_method: 'paynow'; payload: string; status: 'pending' | 'received' | 'voided' }
  | { payment_method: 'cash'; payload: null; status: 'received' }
);
type RemoveResult = 'removed' | 'missing' | 'last';
export type LoginAttempt = { state: string; nonce: string; verifier: string };

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

const paymentTagLabelsSql = `ARRAY(SELECT t.label FROM payment_tags pt JOIN shop_tags t
  ON t.shop_id = pt.shop_id AND t.id = pt.tag_id
  WHERE pt.shop_id = p.shop_id AND pt.reference = p.reference ORDER BY t.key)`;

const reportColumns = `p.reference, p.description, p.amount_cents, p.status, p.created_at, p.received_at, p.payment_method, ${paymentTagLabelsSql} AS tags,
  p.created_by, ca.name AS created_by_name, ca.email AS created_by_email,
  p.received_by AS confirmed_by, ra.name AS confirmed_by_name, ra.email AS confirmed_by_email,
  p.voided_by, va.name AS voided_by_name, va.email AS voided_by_email`;
const reportPeople = `LEFT JOIN accounts ca ON ca.id = p.created_by
  LEFT JOIN accounts ra ON ra.id = p.received_by
  LEFT JOIN accounts va ON va.id = p.voided_by`;
const reportShop = `SELECT s.active_shop_id AS shop_id FROM sessions s
  JOIN shop_members m ON m.account_id = s.account_id AND m.shop_id = s.active_shop_id
  WHERE s.token_hash = $1 AND s.active_shop_id = $2 AND s.expires_at > now()`;
const reportRange = `p.created_at >= ($3::date::timestamp AT TIME ZONE 'Asia/Singapore')
  AND p.created_at < (($4::date + 1)::timestamp AT TIME ZONE 'Asia/Singapore')`;
const reportFilter = `($5::text IS NULL OR p.status = $5)
  AND (cardinality($6::uuid[]) = 0 OR EXISTS (SELECT 1 FROM payment_tags pt
    WHERE pt.shop_id = p.shop_id AND pt.reference = p.reference AND pt.tag_id = ANY($6::uuid[])))`;
const reportSortColumn = {
  billed: 'created_at',
  reference: 'reference',
  amount: 'amount_cents',
  status: 'status',
  confirmed: 'received_at',
};

function reportOrder(query: ReportQuery, alias = 'p') {
  const direction = query.direction === 'asc' ? 'ASC' : 'DESC';
  const column = `${alias}.${reportSortColumn[query.sort]}`;
  const nulls = query.sort === 'confirmed' ? ' NULLS LAST' : '';
  const tie = query.sort === 'reference' ? '' : `, ${alias}.reference ${direction}`;
  return `${column} ${direction}${nulls}${tie}`;
}

function reportParameters(token: string, shop: string, query: ReportQuery) {
  const status = query.status === 'confirmed' ? 'received' : query.status;
  return [
    hash(token),
    shop,
    query.from,
    query.to,
    status === 'all' ? null : status,
    query.tags ?? [],
  ];
}

function paymentPayload(store: Store, reference: string, amountCents: number) {
  return buildPayNowPayload({
    proxyType: store.proxy_type,
    proxyValue: store.proxy_value,
    amountCents,
    merchantName: truncateAnsi(store.display_name, 25).trim() || 'PAYNOW STORE',
    reference,
    description: reference,
  });
}

export class PosRepository {
  constructor(
    private readonly pool: Pool,
    private readonly db: Pool | PoolClient = pool
  ) {}

  async transaction<T>(work: (repository: PosRepository) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(new PosRepository(this.pool, client));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async createShop(account: string, store: Store) {
    const { rows } = await this.db.query<Shop>(
      `WITH shop AS (
         INSERT INTO stores (display_name, proxy_type, proxy_value, recipient_name)
         VALUES ($2, $3, $4, $5)
         RETURNING id, display_name, proxy_type, proxy_value, recipient_name, is_active
       ), membership AS (
         INSERT INTO shop_members (shop_id, account_id) SELECT id, $1 FROM shop
       ) SELECT * FROM shop`,
      [
        account,
        store.display_name,
        store.proxy_type,
        store.proxy_value,
        store.recipient_name ?? null,
      ]
    );
    return rows[0]!;
  }

  async shops(account: string) {
    const { rows } = await this.db.query<Shop>(
      `SELECT s.id, s.display_name, s.proxy_type, s.proxy_value, s.recipient_name, s.is_active
       FROM shop_members m JOIN stores s ON s.id = m.shop_id
       WHERE m.account_id = $1 ORDER BY s.display_name, s.id`,
      [account]
    );
    return rows;
  }

  async shop(account: string, id: string) {
    const { rows } = await this.db.query<Shop>(
      `SELECT s.id, s.display_name, s.proxy_type, s.proxy_value, s.recipient_name, s.is_active
       FROM shop_members m JOIN stores s ON s.id = m.shop_id
       WHERE m.account_id = $1 AND m.shop_id = $2`,
      [account, id]
    );
    return rows[0];
  }

  async members(shop: string) {
    const { rows } = await this.db.query<Member>(
      `SELECT a.id, a.name, a.email, m.joined_at
       FROM shop_members m JOIN accounts a ON a.id = m.account_id
       WHERE m.shop_id = $1 ORDER BY m.joined_at NULLS FIRST, a.id`,
      [shop]
    );
    return rows;
  }

  /** Removes `target` from the shop for `actor` (a member). Leaving is `target === actor`. */
  async removeMember(actor: string, shop: string, target: string) {
    // Inside writeInShop we already hold a transaction; a second one would wait on its session lock.
    const work = async (repo: PosRepository): Promise<RemoveResult> => {
      // Lock the membership rows so two concurrent removals cannot empty the shop.
      const { rows } = await repo.db.query<{ account_id: string }>(
        'SELECT account_id FROM shop_members WHERE shop_id = $1 FOR UPDATE',
        [shop]
      );
      const ids = rows.map((row) => row.account_id);
      if (!ids.includes(actor) || !ids.includes(target)) return 'missing';
      if (ids.length < 2) return 'last';
      await repo.db.query('DELETE FROM shop_members WHERE shop_id = $1 AND account_id = $2', [
        shop,
        target,
      ]);
      await repo.db.query(
        'UPDATE sessions SET active_shop_id = NULL WHERE account_id = $1 AND active_shop_id = $2',
        [target, shop]
      );
      return 'removed';
    };
    return this.db === this.pool ? this.transaction(work) : work(this);
  }

  async actors(ids: string[]) {
    const people = new Map<string, Person>();
    if (ids.length === 0) return people;
    const { rows } = await this.db.query<Person & { id: string }>(
      'SELECT id, name, email FROM accounts WHERE id = ANY($1::uuid[])',
      [ids]
    );
    for (const { id, ...person } of rows) people.set(id, person);
    return people;
  }

  async createInvitation(account: string, shop: string, token: string) {
    const { rowCount } = await this.db.query(
      `INSERT INTO shop_invitations (token_hash, shop_id, invited_by, expires_at)
       SELECT $3, shop_id, account_id, clock_timestamp() + interval '24 hours'
       FROM shop_members WHERE shop_id = $2 AND account_id = $1`,
      [account, shop, hash(token)]
    );
    return rowCount === 1;
  }

  async invitation(account: string, token: string) {
    const { rows } = await this.db.query<{
      id: string;
      display_name: string;
      member: boolean;
    }>(
      `SELECT s.id, s.display_name, EXISTS (
         SELECT 1 FROM shop_members m WHERE m.shop_id = s.id AND m.account_id = $1
       ) AS member
       FROM shop_invitations i JOIN stores s ON s.id = i.shop_id
       WHERE i.token_hash = $2 AND i.redeemed_by IS NULL AND i.expires_at > clock_timestamp()`,
      [account, hash(token)]
    );
    return rows[0];
  }

  async redeemInvitation(account: string, token: string) {
    return this.transaction(async (repo) => {
      const digest = hash(token);
      // Serialize attempts to use the same link. Read its state after acquiring the lock.
      await repo.db.query('SELECT 1 FROM shop_invitations WHERE token_hash = $1 FOR UPDATE', [
        digest,
      ]);
      const invitation = await repo.invitation(account, token);
      if (!invitation) return undefined;
      if (invitation.member) return invitation.id;
      const { rowCount } = await repo.db.query(
        `INSERT INTO shop_members (shop_id, account_id) VALUES ($1, $2)
         ON CONFLICT (shop_id, account_id) DO NOTHING`,
        [invitation.id, account]
      );
      if (rowCount === 1) {
        await repo.db.query('UPDATE shop_invitations SET redeemed_by = $2 WHERE token_hash = $1', [
          digest,
          account,
        ]);
      }
      return invitation.id;
    });
  }

  async account(issuer: string, subject: string, profile: { name?: string; email?: string } = {}) {
    // A missing claim keeps the stored value instead of erasing it.
    const { rows } = await this.db.query<{ id: string }>(
      `INSERT INTO accounts (id, issuer, subject, name, email) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (issuer, subject) DO UPDATE SET
         name = COALESCE(EXCLUDED.name, accounts.name),
         email = COALESCE(EXCLUDED.email, accounts.email)
       RETURNING id`,
      [randomUUID(), issuer, subject, profile.name ?? null, profile.email ?? null]
    );
    return rows[0]!.id;
  }

  async saveAttempt(token: string, attempt: LoginAttempt) {
    await this.db.query('DELETE FROM login_attempts WHERE expires_at <= now()');
    await this.db.query(
      `INSERT INTO login_attempts (token_hash, state, nonce, verifier, expires_at)
       VALUES ($1, $2, $3, $4, now() + interval '10 minutes')`,
      [hash(token), attempt.state, attempt.nonce, attempt.verifier]
    );
  }

  async takeAttempt(token: string, state: string) {
    const { rows } = await this.db.query<LoginAttempt>(
      `DELETE FROM login_attempts WHERE token_hash = $1 AND state = $2 AND expires_at > now()
       RETURNING state, nonce, verifier`,
      [hash(token), state]
    );
    return rows[0];
  }

  async saveSession(token: string, owner: string, expiresAt: Date) {
    await this.db.query('DELETE FROM sessions WHERE expires_at <= now()');
    await this.db.query('INSERT INTO sessions VALUES ($1, $2, $3)', [
      hash(token),
      owner,
      expiresAt,
    ]);
  }

  async session(token: string) {
    return (await this.sessionShop(token))?.account_id;
  }

  async sessionShop(token: string) {
    const { rows } = await this.db.query<
      Person & { account_id: string; active_shop_id: string | null }
    >(
      `SELECT s.account_id, s.active_shop_id, a.name, a.email
       FROM sessions s JOIN accounts a ON a.id = s.account_id
       WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [hash(token)]
    );
    return rows[0];
  }

  async selectShop(token: string, id: string, onlyIfUnset = false) {
    const { rowCount } = await this.db.query(
      `UPDATE sessions s SET active_shop_id = $2
       WHERE s.token_hash = $1 AND s.expires_at > now()
         AND (NOT $3 OR s.active_shop_id IS NULL)
         AND EXISTS (SELECT 1 FROM shop_members m WHERE m.account_id = s.account_id AND m.shop_id = $2)`,
      [hash(token), id, onlyIfUnset]
    );
    return rowCount === 1;
  }

  async lockActiveShop(token: string, id: string) {
    const { rowCount } = await this.db.query(
      `SELECT 1 FROM sessions s
       WHERE s.token_hash = $1 AND s.expires_at > now() AND s.active_shop_id = $2
         AND EXISTS (SELECT 1 FROM shop_members m WHERE m.account_id = s.account_id AND m.shop_id = $2)
       FOR UPDATE OF s`,
      [hash(token), id]
    );
    return rowCount === 1;
  }

  async saveShop(account: string, id: string, store: Store) {
    const { rowCount } = await this.db.query(
      `UPDATE stores s SET display_name = $3, proxy_type = $4, proxy_value = $5, recipient_name = $6
       WHERE s.id = $2 AND EXISTS (
         SELECT 1 FROM shop_members m WHERE m.shop_id = s.id AND m.account_id = $1
       )`,
      [
        account,
        id,
        store.display_name,
        store.proxy_type,
        store.proxy_value,
        store.recipient_name ?? null,
      ]
    );
    return rowCount === 1;
  }

  async setShopActive(account: string, id: string, active: boolean) {
    const { rowCount } = await this.db.query(
      `UPDATE stores s SET is_active = $3
       WHERE s.id = $2 AND EXISTS (
         SELECT 1 FROM shop_members m WHERE m.shop_id = s.id AND m.account_id = $1
       )`,
      [account, id, active]
    );
    return rowCount === 1;
  }

  /** Locks the shop row so a concurrent deactivation waits for the surrounding transaction. */
  async shopIsActive(id: string) {
    const { rows } = await this.db.query<{ is_active: boolean }>(
      'SELECT is_active FROM stores WHERE id = $1 FOR SHARE',
      [id]
    );
    return rows[0]?.is_active === true;
  }

  /** Deletes every payment of the shop and records who did it. Callers confirm first. */
  async resetSales(shop: string, actor: string) {
    const { rowCount } = await this.db.query('DELETE FROM payments WHERE shop_id = $1', [shop]);
    await this.db.query(
      'UPDATE stores SET last_reset_at = now(), last_reset_by = $2 WHERE id = $1',
      [shop, actor]
    );
    return rowCount ?? 0;
  }

  async lastReset(shop: string) {
    const { rows } = await this.db.query<Person & { at: Date | null }>(
      `SELECT s.last_reset_at AS at, a.name, a.email
       FROM stores s LEFT JOIN accounts a ON a.id = s.last_reset_by WHERE s.id = $1`,
      [shop]
    );
    return rows[0]?.at ? { at: rows[0].at, name: rows[0].name, email: rows[0].email } : undefined;
  }

  async paymentShop(account: string, reference: string) {
    const { rows } = await this.db.query<{ id: string; display_name: string }>(
      `SELECT s.id, s.display_name FROM payments p
       JOIN shop_members m ON m.shop_id = p.shop_id JOIN stores s ON s.id = p.shop_id
       WHERE m.account_id = $1 AND p.reference = $2`,
      [account, reference]
    );
    return rows[0];
  }

  async removeSession(token: string) {
    await this.db.query('DELETE FROM sessions WHERE token_hash = $1', [hash(token)]);
  }

  async store(owner: string) {
    const { rows } = await this.db.query<Store>(
      'SELECT display_name, proxy_type, proxy_value, recipient_name FROM stores WHERE owner_id = $1',
      [owner]
    );
    return rows[0];
  }

  async saveStore(owner: string, store: Store) {
    await this.db.query(
      `INSERT INTO stores (owner_id, display_name, proxy_type, proxy_value, recipient_name)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT (owner_id) DO UPDATE SET
       display_name = EXCLUDED.display_name, proxy_type = EXCLUDED.proxy_type,
       proxy_value = EXCLUDED.proxy_value, recipient_name = EXCLUDED.recipient_name`,
      [owner, store.display_name, store.proxy_type, store.proxy_value, store.recipient_name ?? null]
    );
  }

  async payment(scope: Scope, reference: string) {
    const { rows } = await this.db.query<Payment>(
      `SELECT * FROM payments WHERE ${scopeColumn(scope)} = $1 AND reference = $2`,
      [scopeId(scope), reference]
    );
    return rows[0];
  }

  async tagSuggestions(scope: Scope, query: string) {
    const shop = shopOf(scope);
    const { rows } = await this.db.query<{ label: string }>(
      `SELECT label FROM shop_tags WHERE shop_id = ${shop}
        AND strpos(key, $2) > 0 ORDER BY (key = $2) DESC, key LIMIT 12`,
      [scopeId(scope), query]
    );
    return rows.map((row) => row.label);
  }

  async shopTags(scope: Scope) {
    const { rows } = await this.db.query<{ id: string; label: string; sales: number }>(
      `SELECT t.id, t.label, count(pt.reference)::int AS sales FROM shop_tags t
       LEFT JOIN payment_tags pt ON pt.shop_id = t.shop_id AND pt.tag_id = t.id
       WHERE t.shop_id = ${shopOf(scope)} GROUP BY t.id, t.key, t.label ORDER BY t.key`,
      [scopeId(scope)]
    );
    return rows;
  }

  async addTag(scope: Scope, tag: PaymentTag) {
    const { rowCount } = await this.db.query(
      `INSERT INTO shop_tags (shop_id, id, key, label) VALUES (${shopOf(scope)}, $2, $3, $4)
       ON CONFLICT (shop_id, key) DO NOTHING`,
      [scopeId(scope), randomUUID(), tag.key, tag.label]
    );
    return rowCount === 1;
  }

  async renameTag(scope: Scope, id: string, tag: PaymentTag): Promise<'ok' | 'taken' | 'missing'> {
    const { rowCount } = await this.db.query(
      `UPDATE shop_tags SET label = $3, key = $4
       WHERE shop_id = ${shopOf(scope)} AND id = $2
         AND NOT EXISTS (SELECT 1 FROM shop_tags o
           WHERE o.shop_id = shop_tags.shop_id AND o.key = $4 AND o.id <> $2)`,
      [scopeId(scope), id, tag.label, tag.key]
    );
    if (rowCount === 1) return 'ok';
    const { rows } = await this.db.query(
      `SELECT 1 FROM shop_tags WHERE shop_id = ${shopOf(scope)} AND id = $2`,
      [scopeId(scope), id]
    );
    return rows.length ? 'taken' : 'missing';
  }

  async deleteTag(scope: Scope, id: string) {
    await this.db.query(
      `DELETE FROM payment_tags WHERE shop_id = ${shopOf(scope)} AND tag_id = $2`,
      [scopeId(scope), id]
    );
    const { rowCount } = await this.db.query(
      `DELETE FROM shop_tags WHERE shop_id = ${shopOf(scope)} AND id = $2`,
      [scopeId(scope), id]
    );
    return rowCount === 1;
  }

  async recent(scope: Scope) {
    const { rows } = await this.db.query<Payment>(
      `SELECT p.*, ${paymentTagLabelsSql} AS tags FROM payments p
       WHERE p.${scopeColumn(scope)} = $1 AND p.status IN ('pending', 'received')
       ORDER BY p.created_at DESC, p.reference DESC LIMIT 20`,
      [scopeId(scope)]
    );
    return rows;
  }

  async reportTagChoices(token: string, shop: string) {
    const { rows } = await this.db.query<{ id: string; label: string }>(
      `SELECT t.id, t.label FROM shop_tags t JOIN (${reportShop}) authorized USING (shop_id)
       ORDER BY t.key`,
      [hash(token), shop]
    );
    return rows;
  }

  async report(token: string, shop: string, query: ReportQuery): Promise<ShopReport | undefined> {
    const { rows } = await this.db.query<
      ReportRow & {
        billed: string;
        confirmed: string;
        matching_count: string;
        page: number;
        has_row: boolean;
      }
    >(
      `SELECT totals.*, paging.page, result.reference IS NOT NULL AS has_row, result.*
       FROM (${reportShop}) authorized
       CROSS JOIN LATERAL (
         SELECT coalesce(sum(p.amount_cents) FILTER (WHERE p.status IN ('pending', 'received')), 0) AS billed,
                coalesce(sum(p.amount_cents) FILTER (WHERE p.status = 'received'), 0) AS confirmed,
                count(*) FILTER (WHERE ${reportFilter}) AS matching_count
         FROM payments p WHERE p.shop_id = authorized.shop_id AND ${reportRange}
       ) totals
       CROSS JOIN LATERAL (
         SELECT least($7::integer, greatest((totals.matching_count - 1) / $8::integer + 1, 1))::integer AS page
       ) paging
       LEFT JOIN LATERAL (
         SELECT ${reportColumns}
         FROM payments p ${reportPeople}
         WHERE p.shop_id = authorized.shop_id AND ${reportRange} AND ${reportFilter}
         ORDER BY ${reportOrder(query)}
         LIMIT $8 OFFSET ((paging.page::bigint - 1) * $8)
       ) result ON true ORDER BY ${reportOrder(query, 'result')}`,
      [...reportParameters(token, shop, query), query.page, query.size]
    );
    const first = rows[0];
    if (!first) return undefined;
    return {
      billed: BigInt(first.billed),
      confirmed: BigInt(first.confirmed),
      count: Number(first.matching_count),
      page: first.page,
      rows: rows.filter((row) => row.has_row),
    };
  }

  async *reportBatches(
    token: string,
    shop: string,
    query: ReportQuery
  ): AsyncGenerator<ReportRow[] | undefined, void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const parameters = reportParameters(token, shop, query);
      const authorization = await client.query(reportShop, parameters.slice(0, 2));
      if (authorization.rowCount !== 1) {
        yield undefined;
        return;
      }
      await client.query(
        `DECLARE report_export NO SCROLL CURSOR FOR
         SELECT ${reportColumns} FROM payments p
         JOIN (${reportShop}) authorized ON authorized.shop_id = p.shop_id
         ${reportPeople}
         WHERE ${reportRange} AND ${reportFilter}
         ORDER BY ${reportOrder(query)}`,
        parameters
      );
      while (true) {
        const { rows } = await client.query<ReportRow>('FETCH FORWARD 100 FROM report_export');
        yield rows;
        if (rows.length < 100) return;
      }
    } finally {
      let discard = false;
      try {
        await client.query('ROLLBACK');
      } catch {
        discard = true;
      }
      client.release(discard);
    }
  }

  private async insertTagLinks(payment: Payment, tags: PaymentTag[]) {
    if (!tags.length) return;
    const keys = tags.map((tag) => tag.key);
    await this.db.query(
      `INSERT INTO shop_tags (shop_id, id, key, label)
       SELECT $1, id, key, label FROM unnest($2::uuid[], $3::text[], $4::text[]) AS tag(id, key, label)
       ORDER BY key ON CONFLICT (shop_id, key) DO NOTHING`,
      [payment.shop_id, tags.map(() => randomUUID()), keys, tags.map((tag) => tag.label)]
    );
    await this.db.query(
      `INSERT INTO payment_tags (shop_id, reference, tag_id)
       SELECT shop_id, $2, id FROM shop_tags WHERE shop_id = $1 AND key = ANY($3::text[])`,
      [payment.shop_id, payment.reference, keys]
    );
  }

  async issue(
    scope: Scope,
    submission: string,
    amount: number,
    description: string | null = null,
    paymentMethod: PaymentMethod = 'paynow',
    tags: PaymentTag[] = []
  ): Promise<Payment | undefined> {
    if (tags.length && this.db === this.pool) {
      return this.transaction((repo) =>
        repo.issue(scope, submission, amount, description, paymentMethod, tags)
      );
    }
    const store =
      typeof scope === 'string'
        ? await this.store(scope)
        : await this.shop(scope.account, scope.shopId);
    if (!store) return undefined;
    for (let attempt = 0; attempt < 5; attempt++) {
      const ref = generateRef();
      const payload = paymentMethod === 'paynow' ? paymentPayload(store, ref, amount) : null;
      const { rows } = await this.db.query<Payment>(
        `INSERT INTO payments
          (reference, ${scopeColumn(scope)}, submission_id, amount_cents, merchant_name, proxy_type,
           proxy_value, payload, description, created_by, payment_method, recipient_name, status,
           received_at, received_by, submitted_details)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $13, $12,
                 CASE WHEN $11 = 'cash' THEN now() END,
                 CASE WHEN $11 = 'cash' THEN $10::uuid END, $14)
         ON CONFLICT DO NOTHING RETURNING *`,
        [
          ref,
          scopeId(scope),
          submission,
          amount,
          store.display_name,
          store.proxy_type,
          store.proxy_value,
          payload,
          description,
          actor(scope),
          paymentMethod,
          paymentMethod === 'cash' ? 'received' : 'pending',
          store.recipient_name ?? null,
          JSON.stringify({ description, tags: tags.map((tag) => tag.key) }),
        ]
      );
      if (rows[0]) {
        await this.insertTagLinks(rows[0], tags);
        return rows[0];
      }
      const original = await this.db.query<Payment>(
        `SELECT * FROM payments WHERE ${scopeColumn(scope)} = $1 AND submission_id = $2`,
        [scopeId(scope), submission]
      );
      if (original.rows[0]) return original.rows[0];
    }
    throw new Error('Unable to reserve a payment reference.');
  }

  /** A feature is on only when the shop has a row for it with enabled = true. */
  async featureEnabled(scope: Scope, feature: string) {
    const { rows } = await this.db.query<{ enabled: boolean }>(
      `SELECT enabled FROM shop_features WHERE shop_id = ${shopOf(scope)} AND feature = $2`,
      [scopeId(scope), feature]
    );
    return rows[0]?.enabled === true;
  }

  async paymentPhoto(scope: Scope, reference: string) {
    const { rows } = await this.db.query<{ object_key: string; content_type: string }>(
      `SELECT ph.object_key, ph.content_type
       FROM payment_photos ph JOIN payments p ON p.shop_id = ph.shop_id AND p.reference = ph.reference
       WHERE p.${scopeColumn(scope)} = $1 AND p.reference = $2`,
      [scopeId(scope), reference]
    );
    return rows[0];
  }

  /** Sets the photo of a pending or received payment; returns the previous object key, if any. */
  async setPhoto(
    scope: Scope,
    reference: string,
    photo: { key: string; type: string; size: number }
  ): Promise<{ previous: string | null } | undefined> {
    const { rows } = await this.db.query<{ previous: string | null }>(
      `WITH target AS (
         SELECT shop_id, reference FROM payments
         WHERE ${scopeColumn(scope)} = $1 AND reference = $2 AND status IN ('pending', 'received')
       ), old AS (
         SELECT ph.object_key FROM payment_photos ph JOIN target t
           ON t.shop_id = ph.shop_id AND t.reference = ph.reference
       )
       INSERT INTO payment_photos (shop_id, reference, object_key, content_type, size_bytes, created_by)
       SELECT shop_id, reference, $3, $4, $5, $6 FROM target
       ON CONFLICT (shop_id, reference) DO UPDATE SET
         object_key = EXCLUDED.object_key, content_type = EXCLUDED.content_type,
         size_bytes = EXCLUDED.size_bytes, created_by = EXCLUDED.created_by, created_at = now()
       RETURNING (SELECT object_key FROM old) AS previous`,
      [scopeId(scope), reference, photo.key, photo.type, photo.size, actor(scope)]
    );
    return rows[0];
  }

  /** Removes the photo of a pending or received payment; returns its object key. */
  async removePhoto(scope: Scope, reference: string) {
    const { rows } = await this.db.query<{ object_key: string }>(
      `DELETE FROM payment_photos ph USING payments p
       WHERE p.shop_id = ph.shop_id AND p.reference = ph.reference
         AND p.${scopeColumn(scope)} = $1 AND p.reference = $2 AND p.status IN ('pending', 'received')
       RETURNING ph.object_key`,
      [scopeId(scope), reference]
    );
    return rows[0]?.object_key;
  }

  async photoKeys(shop: string) {
    const { rows } = await this.db.query<{ object_key: string }>(
      'SELECT object_key FROM payment_photos WHERE shop_id = $1',
      [shop]
    );
    return rows.map((row) => row.object_key);
  }

  async paymentTagLabels(payment: Payment) {
    const { rows } = await this.db.query<{ label: string }>(
      `SELECT t.label FROM payment_tags pt JOIN shop_tags t
         ON t.shop_id = pt.shop_id AND t.id = pt.tag_id
       WHERE pt.shop_id = $1 AND pt.reference = $2 ORDER BY t.key`,
      [payment.shop_id, payment.reference]
    );
    return rows.map((row) => row.label);
  }

  async editDetails(
    scope: Scope,
    payment: Payment,
    description: string | null,
    tags: PaymentTag[]
  ): Promise<Payment | undefined> {
    if (this.db === this.pool) {
      return this.transaction((repo) => repo.editDetails(scope, payment, description, tags));
    }
    const { rows } = await this.db.query<Payment>(
      `UPDATE payments
       SET submitted_details = COALESCE(submitted_details, jsonb_build_object('description', description, 'tags', '[]'::jsonb)),
           description = $4, revision = revision + 1
       WHERE ${scopeColumn(scope)} = $1 AND reference = $2 AND revision = $3
         AND status IN ('pending', 'received') RETURNING *`,
      [scopeId(scope), payment.reference, payment.revision, description]
    );
    const updated = rows[0];
    if (!updated) return;
    await this.db.query('DELETE FROM payment_tags WHERE shop_id = $1 AND reference = $2', [
      updated.shop_id,
      updated.reference,
    ]);
    await this.insertTagLinks(updated, tags);
    return updated;
  }

  async editAmount(scope: Scope, payment: Payment, amount: number) {
    const payload = paymentPayload(
      { ...payment, display_name: payment.merchant_name },
      payment.reference,
      amount
    );
    const { rows } = await this.db.query<Payment>(
      `UPDATE payments SET original_amount_cents = COALESCE(original_amount_cents, amount_cents),
         amount_cents = $4, payload = $5, revision = revision + 1
       WHERE ${scopeColumn(scope)} = $1 AND reference = $2 AND revision = $3 AND status = 'pending' RETURNING *`,
      [scopeId(scope), payment.reference, payment.revision, amount, payload]
    );
    return rows[0];
  }

  async receive(scope: Scope, reference: string, revision: number) {
    const { rows } = await this.db.query<Payment>(
      `UPDATE payments SET status = 'received', received_by = $4, received_at = now(),
         revision = revision + 1
       WHERE ${scopeColumn(scope)} = $1 AND reference = $2 AND revision = $3 AND status = 'pending' RETURNING *`,
      [scopeId(scope), reference, revision, actor(scope)]
    );
    return rows[0];
  }

  async voidPayment(scope: Scope, reference: string, revision: number) {
    const { rows } = await this.db.query<Payment>(
      `UPDATE payments SET status = 'voided', voided_at = now(), voided_by = $4, revision = revision + 1
       WHERE ${scopeColumn(scope)} = $1 AND reference = $2 AND revision = $3 AND status = 'pending' RETURNING *`,
      [scopeId(scope), reference, revision, actor(scope)]
    );
    return rows[0];
  }
}
