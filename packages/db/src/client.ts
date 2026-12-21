import { drizzle } from 'drizzle-orm/d1';
import type { D1Database } from '@cloudflare/workers-types';
import * as schema from './schema';

export type Database = ReturnType<typeof createDb>;

/** ينشئ اتصال Drizzle بقاعدة Cloudflare D1 عبر Workers binding. */
export function createDb(d1: D1Database) {
  if (!d1) throw new Error('D1 binding "DB" is not available');
  return drizzle(d1, { schema });
}

export { schema };
