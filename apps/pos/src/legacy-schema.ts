import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';

export const posTables = ['accounts', 'login_attempts', 'payments', 'sessions', 'stores'];

// SHA-256 of the PostgreSQL catalog definitions produced by 001_initial.sql.
// The migration tests check this fingerprint against both the legacy SQL and the Drizzle baseline.
export const legacySchemaFingerprint =
  '780e6fc45409689b29aa6b3fcce7d55642945270c281d2b562494745348353d3';

export async function readLegacySchemaFingerprint(client: PoolClient, schema: string) {
  const { rows } = await client.query<{ definition: unknown[] }>(
    `WITH pos_tables AS (
       SELECT relation.oid, relation.relname, relation.relkind
       FROM pg_class AS relation
       JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
       WHERE namespace.nspname = $1 AND relation.relname = ANY($2::text[])
     ), definitions AS (
       SELECT relname AS table_name, 0 AS child_kind, '' AS child_name,
              json_build_array(relname, relkind) AS definition
       FROM pos_tables
       UNION ALL
       SELECT t.relname, 1, a.attname,
              json_build_array(a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull,
                pg_get_expr(d.adbin, d.adrelid))
       FROM pos_tables AS t
       JOIN pg_attribute AS a ON a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped
       LEFT JOIN pg_attrdef AS d ON d.adrelid = t.oid AND d.adnum = a.attnum
       UNION ALL
       SELECT t.relname, 2, c.conname,
              json_build_array(c.conname, c.contype, c.convalidated, pg_get_constraintdef(c.oid))
       FROM pos_tables AS t
       JOIN pg_constraint AS c ON c.conrelid = t.oid
       WHERE c.contype IN ('p', 'u', 'c', 'f', 'x')
       UNION ALL
       SELECT t.relname, 3, index_relation.relname,
              json_build_array(index_relation.relname, i.indisunique, i.indisvalid,
                split_part(pg_get_indexdef(i.indexrelid), ' USING ', 2))
       FROM pos_tables AS t
       JOIN pg_index AS i ON i.indrelid = t.oid
       JOIN pg_class AS index_relation ON index_relation.oid = i.indexrelid
     )
     SELECT definition FROM definitions
     ORDER BY table_name COLLATE "C", child_kind, child_name COLLATE "C"`,
    [schema, posTables]
  );
  if (rows.length === 0) return null;
  return createHash('sha256')
    .update(JSON.stringify(rows.map(({ definition }) => definition)))
    .digest('hex');
}
