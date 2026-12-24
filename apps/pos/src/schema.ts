import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

import type { SubmittedDetails } from './payment-tags';

export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').primaryKey(),
    issuer: text('issuer').notNull(),
    subject: text('subject').notNull(),
    name: text('name'),
    email: text('email'),
  },
  (table) => [unique('accounts_issuer_subject_key').on(table.issuer, table.subject)]
);

export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    accountId: uuid('account_id').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    activeShopId: uuid('active_shop_id'),
  },
  (table) => [
    foreignKey({
      columns: [table.accountId],
      foreignColumns: [accounts.id],
      name: 'sessions_account_id_fkey',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.activeShopId],
      foreignColumns: [stores.id],
      name: 'sessions_active_shop_id_fkey',
    }).onDelete('set null'),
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
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id'),
    displayName: text('display_name').notNull(),
    proxyType: text('proxy_type').notNull(),
    proxyValue: text('proxy_value').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    recipientName: text('recipient_name'),
    lastResetAt: timestamp('last_reset_at', { withTimezone: true }),
    lastResetBy: uuid('last_reset_by'),
  },
  (table) => [
    foreignKey({
      columns: [table.ownerId],
      foreignColumns: [accounts.id],
      name: 'stores_owner_id_fkey',
    }),
    foreignKey({
      columns: [table.lastResetBy],
      foreignColumns: [accounts.id],
      name: 'stores_last_reset_by_fkey',
    }),
    unique('stores_owner_id_key').on(table.ownerId),
    check('stores_display_name_check', sql`length(trim(${table.displayName})) BETWEEN 1 AND 80`),
    check(
      'stores_recipient_name_check',
      sql`${table.recipientName} IS NULL OR length(trim(${table.recipientName})) BETWEEN 1 AND 80`
    ),
    check('stores_proxy_type_check', sql`${table.proxyType} IN ('mobile', 'uen')`),
  ]
);

export const shopMembers = pgTable(
  'shop_members',
  {
    shopId: uuid('shop_id')
      .notNull()
      .references(() => stores.id),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accounts.id),
    joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.shopId, table.accountId] }),
    index('shop_members_account_id_idx').on(table.accountId),
  ]
);

export const shopInvitations = pgTable('shop_invitations', {
  tokenHash: text('token_hash').primaryKey(),
  shopId: uuid('shop_id')
    .notNull()
    .references(() => stores.id),
  invitedBy: uuid('invited_by')
    .notNull()
    .references(() => accounts.id),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  redeemedBy: uuid('redeemed_by').references(() => accounts.id),
});

export type PaymentMethod = 'paynow' | 'cash';

export const payments = pgTable(
  'payments',
  {
    reference: text('reference').primaryKey(),
    ownerId: uuid('owner_id'),
    shopId: uuid('shop_id').notNull(),
    submissionId: uuid('submission_id').notNull(),
    amountCents: integer('amount_cents').notNull(),
    originalAmountCents: integer('original_amount_cents'),
    description: text('description'),
    submittedDetails: jsonb('submitted_details').$type<SubmittedDetails>(),
    revision: integer('revision').notNull().default(0),
    merchantName: text('merchant_name').notNull(),
    recipientName: text('recipient_name'),
    proxyType: text('proxy_type').notNull(),
    proxyValue: text('proxy_value').notNull(),
    payload: text('payload'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    status: text('status').notNull().default('pending'),
    receivedAt: timestamp('received_at', { withTimezone: true }),
    receivedBy: uuid('received_by'),
    voidedAt: timestamp('voided_at', { withTimezone: true }),
    createdBy: uuid('created_by'),
    voidedBy: uuid('voided_by'),
    paymentMethod: text('payment_method').$type<PaymentMethod>().notNull().default('paynow'),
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
    foreignKey({
      columns: [table.createdBy],
      foreignColumns: [accounts.id],
      name: 'payments_created_by_fkey',
    }),
    foreignKey({
      columns: [table.voidedBy],
      foreignColumns: [accounts.id],
      name: 'payments_voided_by_fkey',
    }),
    foreignKey({
      columns: [table.shopId],
      foreignColumns: [stores.id],
      name: 'payments_shop_id_fkey',
    }),
    unique('payments_shop_reference_key').on(table.shopId, table.reference),
    unique('payments_shop_id_submission_id_key').on(table.shopId, table.submissionId),
    unique('payments_owner_id_submission_id_key').on(table.ownerId, table.submissionId),
    index('payments_shop_recent').on(
      table.shopId,
      table.createdAt.desc().nullsFirst(),
      table.reference.desc().nullsFirst()
    ),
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
    check(
      'payments_recipient_name_check',
      sql`${table.recipientName} IS NULL OR length(trim(${table.recipientName})) BETWEEN 1 AND 80`
    ),
    check('payments_proxy_type_check', sql`${table.proxyType} IN ('mobile', 'uen')`),
    check(
      'payments_method_check',
      sql`(${table.paymentMethod} = 'paynow' AND ${table.payload} IS NOT NULL)
        OR (${table.paymentMethod} = 'cash' AND ${table.payload} IS NULL
          AND ${table.status} = 'received'
          AND ${table.createdBy} IS NOT NULL AND ${table.createdBy} = ${table.receivedBy}
          AND ${table.createdAt} = ${table.receivedAt})`
    ),
    check(
      'payments_check',
      sql`(${table.status} = 'pending' AND ${table.receivedAt} IS NULL
          AND ${table.receivedBy} IS NULL AND ${table.voidedAt} IS NULL)
        OR (${table.status} = 'received' AND ${table.receivedAt} IS NOT NULL
          AND ${table.receivedBy} IS NOT NULL
          AND ${table.voidedAt} IS NULL)
        OR (${table.status} = 'voided' AND ${table.receivedAt} IS NULL
          AND ${table.receivedBy} IS NULL AND ${table.voidedAt} IS NOT NULL)`
    ),
  ]
);

export const shopTags = pgTable(
  'shop_tags',
  {
    shopId: uuid('shop_id')
      .notNull()
      .references(() => stores.id),
    id: uuid('id').notNull(),
    key: text('key').notNull(),
    label: text('label').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.shopId, table.id] }),
    unique('shop_tags_shop_key').on(table.shopId, table.key),
    check('shop_tags_label_length', sql`length(${table.label}) BETWEEN 1 AND 40`),
  ]
);

export const paymentTags = pgTable(
  'payment_tags',
  {
    shopId: uuid('shop_id').notNull(),
    reference: text('reference').notNull(),
    tagId: uuid('tag_id').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.shopId, table.reference, table.tagId] }),
    foreignKey({
      columns: [table.shopId, table.reference],
      foreignColumns: [payments.shopId, payments.reference],
      name: 'payment_tags_payment_fkey',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.shopId, table.tagId],
      foreignColumns: [shopTags.shopId, shopTags.id],
      name: 'payment_tags_tag_fkey',
    }),
    index('payment_tags_by_tag').on(table.shopId, table.tagId, table.reference),
  ]
);

export const paymentPhotos = pgTable(
  'payment_photos',
  {
    shopId: uuid('shop_id').notNull(),
    reference: text('reference').notNull(),
    objectKey: text('object_key').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdBy: uuid('created_by').references(() => accounts.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.shopId, table.reference] }),
    foreignKey({
      columns: [table.shopId, table.reference],
      foreignColumns: [payments.shopId, payments.reference],
      name: 'payment_photos_payment_fkey',
    }).onDelete('cascade'),
    check('payment_photos_size', sql`${table.sizeBytes} BETWEEN 1 AND 10485760`),
  ]
);

/** Features switched on for individual shops. A feature is on only for a row with enabled = true. */
export const shopFeatures = pgTable(
  'shop_features',
  {
    shopId: uuid('shop_id')
      .notNull()
      .references(() => stores.id),
    feature: text('feature').notNull(),
    enabled: boolean('enabled').notNull(),
  },
  (table) => [primaryKey({ columns: [table.shopId, table.feature] })]
);
