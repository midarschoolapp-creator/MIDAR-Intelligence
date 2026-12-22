import { getCloudflareContext } from '@opennextjs/cloudflare';
import type { D1Database } from '@cloudflare/workers-types';
import { createDb, type Database } from '@madar/db';

/** اتصال قاعدة D1 عبر Workers binding. يُستدعى وقت التشغيل فقط. */
export function getDb(): Database {
  const { env } = getCloudflareContext();
  const binding = (env as unknown as { DB?: D1Database }).DB;
  if (!binding) throw new Error('D1 binding "DB" is not configured');
  return createDb(binding);
}
