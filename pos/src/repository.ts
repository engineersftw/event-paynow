import { createHash, randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { generateRef } from '../../src/db/proxy-validation';
import { buildPayNowPayload, type ProxyType, truncateAnsi } from '../../src/sgqr/paynow';

export type Store = { display_name: string; proxy_type: ProxyType; proxy_value: string };
export type Payment = {
  reference: string;
  owner_id: string;
  submission_id: string;
  amount_cents: number;
  merchant_name: string;
  proxy_type: ProxyType;
  proxy_value: string;
  payload: string;
  created_at: Date;
  status: 'pending' | 'received';
  received_at: Date | null;
  received_by: string | null;
};
export type LoginAttempt = { state: string; nonce: string; verifier: string };

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export class PosRepository {
  constructor(private readonly pool: Pool) {}

  async account(issuer: string, subject: string) {
    const { rows } = await this.pool.query<{ id: string }>(
      `INSERT INTO accounts (id, issuer, subject) VALUES ($1, $2, $3)
       ON CONFLICT (issuer, subject) DO UPDATE SET subject = EXCLUDED.subject RETURNING id`,
      [randomUUID(), issuer, subject]
    );
    return rows[0]!.id;
  }

  async saveAttempt(token: string, attempt: LoginAttempt) {
    await this.pool.query('DELETE FROM login_attempts WHERE expires_at <= now()');
    await this.pool.query(
      `INSERT INTO login_attempts (token_hash, state, nonce, verifier, expires_at)
       VALUES ($1, $2, $3, $4, now() + interval '10 minutes')`,
      [hash(token), attempt.state, attempt.nonce, attempt.verifier]
    );
  }

  async takeAttempt(token: string, state: string) {
    const { rows } = await this.pool.query<LoginAttempt>(
      `DELETE FROM login_attempts WHERE token_hash = $1 AND state = $2 AND expires_at > now()
       RETURNING state, nonce, verifier`,
      [hash(token), state]
    );
    return rows[0];
  }

  async saveSession(token: string, owner: string, expiresAt: Date) {
    await this.pool.query('DELETE FROM sessions WHERE expires_at <= now()');
    await this.pool.query('INSERT INTO sessions VALUES ($1, $2, $3)', [
      hash(token),
      owner,
      expiresAt,
    ]);
  }

  async session(token: string) {
    const { rows } = await this.pool.query<{ account_id: string }>(
      'SELECT account_id FROM sessions WHERE token_hash = $1 AND expires_at > now()',
      [hash(token)]
    );
    return rows[0]?.account_id;
  }

  async removeSession(token: string) {
    await this.pool.query('DELETE FROM sessions WHERE token_hash = $1', [hash(token)]);
  }

  async store(owner: string) {
    const { rows } = await this.pool.query<Store>(
      'SELECT display_name, proxy_type, proxy_value FROM stores WHERE owner_id = $1',
      [owner]
    );
    return rows[0];
  }

  async saveStore(owner: string, store: Store) {
    await this.pool.query(
      `INSERT INTO stores (owner_id, display_name, proxy_type, proxy_value)
       VALUES ($1, $2, $3, $4) ON CONFLICT (owner_id) DO UPDATE SET
       display_name = EXCLUDED.display_name, proxy_type = EXCLUDED.proxy_type,
       proxy_value = EXCLUDED.proxy_value`,
      [owner, store.display_name, store.proxy_type, store.proxy_value]
    );
  }

  async payment(owner: string, reference: string) {
    const { rows } = await this.pool.query<Payment>(
      'SELECT * FROM payments WHERE owner_id = $1 AND reference = $2',
      [owner, reference]
    );
    return rows[0];
  }

  async recent(owner: string) {
    const { rows } = await this.pool.query<Payment>(
      'SELECT * FROM payments WHERE owner_id = $1 ORDER BY created_at DESC, reference DESC LIMIT 20',
      [owner]
    );
    return rows;
  }

  async issue(owner: string, submission: string, amount: number) {
    const store = await this.store(owner);
    if (!store) return undefined;
    for (let attempt = 0; attempt < 5; attempt++) {
      const ref = generateRef();
      const payload = buildPayNowPayload({
        proxyType: store.proxy_type,
        proxyValue: store.proxy_value,
        amountCents: amount,
        merchantName: truncateAnsi(store.display_name, 25).trim() || 'PAYNOW STORE',
        reference: ref,
        description: ref,
      });
      const { rows } = await this.pool.query<Payment>(
        `INSERT INTO payments
          (reference, owner_id, submission_id, amount_cents, merchant_name, proxy_type, proxy_value, payload)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT DO NOTHING RETURNING *`,
        [
          ref,
          owner,
          submission,
          amount,
          store.display_name,
          store.proxy_type,
          store.proxy_value,
          payload,
        ]
      );
      if (rows[0]) return rows[0];
      const original = await this.pool.query<Payment>(
        'SELECT * FROM payments WHERE owner_id = $1 AND submission_id = $2',
        [owner, submission]
      );
      if (original.rows[0]) return original.rows[0];
    }
    throw new Error('Unable to reserve a payment reference.');
  }

  async receive(owner: string, reference: string) {
    const { rows } = await this.pool.query<Payment>(
      `UPDATE payments SET status = 'received', received_by = $1, received_at = now()
       WHERE owner_id = $1 AND reference = $2 AND status = 'pending' RETURNING *`,
      [owner, reference]
    );
    return rows[0] ?? this.payment(owner, reference);
  }
}
