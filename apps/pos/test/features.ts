import type { Pool } from 'pg';
import { photoUpload } from '../src/features';

/** Stands in for the operator's data patch in Supabase. */
export function setFeature(pool: Pool, shop: string, enabled = true, feature = photoUpload) {
  return pool.query(
    `INSERT INTO shop_features (shop_id, feature, enabled) VALUES ($1, $2, $3)
     ON CONFLICT (shop_id, feature) DO UPDATE SET enabled = EXCLUDED.enabled`,
    [shop, feature, enabled]
  );
}
