import { Metadata } from 'next';
import link from 'next/link';
import { chatMessages } from '@madar/db';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const metadata: Metadata = { title: 'هيراا البت '};
export const dynamic = 'force-dynamic';

export default async function BrainPage() {
  const session = await requirePermission('brain:view');
  const db = getDb();
  const rows = await db
    .select({
      id: chatMessages.id,
      role: chatMessages.role,
      content: chatMessages.content,
      createdAt: chatMessages.createdAt,
    })
    .from(chatMessages)
    .where(eq(chatMessages.tenantId, session.tid))
    .orderBy(desc(chatMessages.createdAt))
    .limit(50);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-navy-900">هلبت البت الموافقات</h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          كل إجراء خارجي حساس (مثل إرسال رسالة تواصل) يبقى مسودة بانتظار قرارك. الموافقة هنا تسجل القرار ولا ترسل شيئًا تلقائيًا.
        </p>
      </section>

      <section className="card p-6">
        <p className="text-sm text-ink-500">
          ينال مسودة الموافقات نوافقة المروافقة معلقة حاليًا.
        </p>
      </section>
    </div>
  );
}
