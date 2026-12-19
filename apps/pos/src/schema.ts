import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').primaryKey(),
    issuer: text('issuer').notNull(),
    subject: text('subject').notNull(),
  },
  (table) => [unique('accounts_issuer_subject_key').on(table.issuer, table.subject)]
);

export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    accountId: uuid('account_id').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.accountId],
      foreignColumns: [accounts.id],
      name: 'sessions_account_id_fkey',
    }).onDelete('cascade'),
    index('sessions_expiration').on(table.expiresAt),
  ]
);

export const loginAttempts = pgTable(
  'login_attempts',
  {
    tokenHash: text('token_hash').primaryKey(),
    state: text('state').notNull(),
    nonce: text('nonce').notNull(),
    verifier: text('verifier').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('login_attempts_expiration').on(table.expiresAt)]
);

export const stores = pgTable(
  'stores',
  {
    ownerId: uuid('owner_id').primaryKey(),
    displayName: text('display_name').notNull(),
    proxyType: text('proxy_type').notNull(),
    proxyValue: text('proxy_value').notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.ownerId],
      foreignColumns: [accounts.id],
      name: 'stores_owner_id_fkey',
    }),
    check('stores_display_name_check', sql`length(trim(${table.displayName})) BETWEEN 1 AND 80`),
    check('stores_proxy_type_check', sql`${table.proxyType} IN ('mobile', 'uen')`),
  ]
);

export const payments = pgTable(
  'payments',
  {
    reference: text('reference').primaryKey(),
    ownerId: uuid('owner_id').notNull(),
    submissionId: uuid('submission_id').notNull(),
    amountCents: integer('amount_cents').notNull(),
    originalAmountCents: integer('original_amount_cents'),
    description: text('description'),
    revision: integer('revision').notNull().default(0),
    merchantName: text('merchant_name').notNull(),
    proxyType: text('proxy_type').notNull(),
    proxyValue: text('proxy_value').notNull(),
    payload: text('payload').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    status: text('status').notNull().default('pending'),
    receivedAt: timestamp('received_at', { withTimezone: true }),
    receivedBy: uuid('received_by'),
    voidedAt: timestamp('voided_at', { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      columns: [table.ownerId],
      foreignColumns: [stores.ownerId],
      name: 'payments_owner_id_fkey',
    }),
    foreignKey({
      columns: [table.receivedBy],
      foreignColumns: [accounts.id],
      name: 'payments_received_by_fkey',
    }),
    unique('payments_owner_id_submission_id_key').on(table.ownerId, table.submissionId),
    index('payments_recent').on(
      table.ownerId,
      table.createdAt.desc().nullsFirst(),
      table.reference.desc().nullsFirst()
    ),
    check('payments_reference_check', sql`${table.reference} ~ '^[A-Z2-7]{10}$'`),
    check('payments_amount_cents_check', sql`${table.amountCents} BETWEEN 1 AND 10000000`),
    check(
      'payments_original_amount_check',
      sql`${table.originalAmountCents} BETWEEN 1 AND 10000000`
    ),
    check('payments_description_check', sql`length(${table.description}) BETWEEN 1 AND 120`),
    check('payments_revision_check', sql`${table.revision} >= 0`),
    check('payments_proxy_type_check', sql`${table.proxyType} IN ('mobile', 'uen')`),
    check(
      'payments_check',
      sql`(${table.status} = 'pending' AND ${table.receivedAt} IS NULL
          AND ${table.receivedBy} IS NULL AND ${table.voidedAt} IS NULL)
        OR (${table.status} = 'received' AND ${table.receivedAt} IS NOT NULL
          AND ${table.receivedBy} IS NOT NULL AND ${table.receivedBy} = ${table.ownerId}
          AND ${table.voidedAt} IS NULL)
        OR (${table.status} = 'voided' AND ${table.receivedAt} IS NULL
          AND ${table.receivedBy} IS NULL AND ${table.voidedAt} IS NOT NULL)`
    ),
  ]
);
