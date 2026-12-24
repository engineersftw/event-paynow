import { escapeIdentifier, type Pool } from 'pg';

const tableGrants = [
  {
    privileges: ['SELECT'],
    tables: ['accounts', 'stores', 'payments', 'login_attempts', 'sessions'],
  },
  { privileges: ['INSERT', 'UPDATE'], tables: ['accounts', 'stores', 'payments'] },
  { privileges: ['INSERT', 'DELETE'], tables: ['login_attempts', 'sessions'] },
  { privileges: ['SELECT', 'INSERT'], tables: ['shop_members', 'shop_invitations'] },
  // Feature switches are changed by the operator in the database; the app only reads them.
  { privileges: ['SELECT'], tables: ['shop_features'] },
  { privileges: ['SELECT', 'INSERT'], tables: ['shop_tags', 'payment_tags'] },
  { privileges: ['DELETE'], tables: ['payment_tags', 'shop_tags'] },
  // A payment's optional photo is added, replaced and removed; reset removes rows by cascade.
  { privileges: ['SELECT', 'INSERT', 'UPDATE', 'DELETE'], tables: ['payment_photos'] },
  // Reset sales deletes a shop's payments; leaving or removing a shopkeeper deletes a membership.
  { privileges: ['DELETE'], tables: ['payments', 'shop_members'] },
];
const columnGrants = [
  { table: 'sessions', column: 'active_shop_id' },
  { table: 'shop_invitations', column: 'redeemed_by' },
  // Removing a shopkeeper locks the shop's membership rows with SELECT ... FOR UPDATE.
  { table: 'shop_members', column: 'joined_at' },
  // Renaming a tag changes its label and its lookup key.
  { table: 'shop_tags', column: 'label' },
  { table: 'shop_tags', column: 'key' },
];

async function connectionIdentity(pool: Pool) {
  const { rows } = await pool.query<{ database: string; schema: string | null; role: string }>(
    'SELECT current_database() AS database, current_schema() AS schema, current_user AS role'
  );
  return rows[0]!;
}

export async function grantRuntimeAccess(migration: Pool, runtime: Pool) {
  const [owner, app] = await Promise.all([
    connectionIdentity(migration),
    connectionIdentity(runtime),
  ]);
  if (!owner.schema || owner.database !== app.database || owner.schema !== app.schema) {
    throw new Error(
      'The migration and runtime POS connections must use the same database and schema.'
    );
  }
  if (
    owner.role === app.role ||
    ['postgres', 'anon', 'authenticated', 'service_role'].includes(app.role)
  ) {
    throw new Error('Configure a dedicated restricted POS runtime login.');
  }

  const grantee = escapeIdentifier(app.role);
  const schema = escapeIdentifier(owner.schema);
  const qualify = (table: string) => `${schema}.${escapeIdentifier(table)}`;
  const grants = [
    ...tableGrants.map(
      ({ privileges, tables }) =>
        `GRANT ${privileges.join(', ')} ON TABLE ${tables.map(qualify).join(', ')} TO ${grantee}`
    ),
    ...columnGrants.map(
      ({ table, column }) =>
        `GRANT UPDATE (${escapeIdentifier(column)}) ON TABLE ${qualify(table)} TO ${grantee}`
    ),
  ];
  await migration.query(grants.join(';\n'));

  const required = [
    ...tableGrants.flatMap(({ privileges, tables }) =>
      tables.flatMap((table) => privileges.map((privilege) => ({ table, privilege })))
    ),
    ...columnGrants.map((grant) => ({ ...grant, privilege: 'UPDATE' })),
  ];
  const { rows: missing } = await runtime.query<{ table: string; privilege: string }>(
    `SELECT "table", privilege
     FROM jsonb_to_recordset($1::jsonb) AS acl("table" text, "column" text, privilege text)
     WHERE NOT CASE WHEN "column" IS NULL THEN
       has_table_privilege(format('%I.%I', $2::text, "table"), privilege)
     ELSE
       has_column_privilege(format('%I.%I', $2::text, "table"), "column", privilege)
     END`,
    [JSON.stringify(required), owner.schema]
  );
  if (missing.length) {
    throw new Error(`POS runtime database privileges are missing for ${missing[0]!.table}.`);
  }
}
