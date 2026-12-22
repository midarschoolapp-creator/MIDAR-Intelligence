// مدخل Worker مخصص: يعيد استخدام معالج OpenNext ويضيف المهمة المجدولة (Cron).
// @ts-ignore يُولَّد وقت البناء في .open-next/worker.js
import openNextHandler from './.open-next/worker.js';

interface WorkerEnv {
  SELF?: { fetch(input: string, init?: RequestInit): Promise<Response> };
  CRON_SECRET?: string;
}

interface CronContext {
  waitUntil(promise: Promise<unknown>): void;
}

export default {
  fetch: openNextHandler.fetch,

  /** كل يوم 03:00 UTC (06:00 بتوقيت صنعاء): إعادة فحص المؤسسات الأقدم فحصًا. */
  async scheduled(_controller: { cron: string }, env: WorkerEnv, ctx: CronContext): Promise<void> {
    ctx.waitUntil(
      (async () => {
        try {
          if (!env.SELF || !env.CRON_SECRET) {
            console.error('research_cron: missing SELF binding or CRON_SECRET');
            return;
          }
          const res = await env.SELF.fetch('https://madar-intelligence.internal/api/research/recheck', {
            method: 'POST',
            headers: { authorization: `Bearer ${env.CRON_SECRET}` },
          });
          // قراءة كامل الرد حتى لا يُلغى العمل مع انتهاء الطلب.
          await res.text();
        } catch (error) {
          console.error('research_cron_failed', error);
        }
      })(),
    );
  },
};

// إعادة تصدير كائنات OpenNext المخزنة (مطلوبة عند استخدام Durable Objects للتخزين المؤقت).
// @ts-ignore يُولَّد وقت البناء
export { DOQueueHandler, DOShardedTagCache } from './.open-next/worker.js';
