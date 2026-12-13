import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';

export function loadLocalEnv() {
  const path = fileURLToPath(new URL('../.env', import.meta.url));
  const { error } = config({ path, quiet: true });
  if (error && (!('code' in error) || error.code !== 'ENOENT')) {
    throw error;
  }
}
