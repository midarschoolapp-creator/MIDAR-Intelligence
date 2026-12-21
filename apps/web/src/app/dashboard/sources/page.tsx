import { Metadata } from 'next';
import { desc, eq } from 'drizzle-orm';
import { sources, approvals, feedback } from '@madar/db';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const metadata: Metadata = { title: 'الموافقات' };

export const dynamic = 'force-dynamic';

const ERROR_MESSAGES: Record<string, string> = {
  missing: 'طلب غير مكتمل.',
  decision: 'قرار غير صالح.',
  not_found: 'سجل الموافقة غير موجود.',
  already_decided: 'تم البت في هذا الطلب مسبقًا.',
  bad_request: 'طلب غير صالح.',
  server: 'تعذر حفظ القرار الآن.',
};

function formatDate(value: Date | number | null | undefined): string {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-YE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(d);
}

export default async function SourcesPage({ searchParams}: {
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const session = await requirePermission('sources:view');
  const { done, error } = await searchParams;
  const db = getDb();

  const rows = await db
    .select(
      {
        id: sources.id,
        name: sources.name,
        type: sources.type,
        status: sources.status,
        createdAt: sources.createdAt,
      },
    )
    .from(sources)
    .where(eq(sources.tenantId, session.tid))
    .orderBy(desc(sources.createdAt));

  const pendingApprovals = await db
    .select(
      {
        id: approvals.id,
        actionType: approvals.actionType,
        payload: approvals.payload,
        status: approvals.status,
        createdAt: approvals.createdAt,
      },
    )
    .from(approvals)
    .where(eq(approvals.tenantId, session.tid))
    .where(eq(approvals.status, 'pending'))
    .orderBy(desc(approvals.createdAt))
    .limit(100);

  const errorMessage = error ? (ERROR_MESSAGES[error] ?? error) : null;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-navy-900 sm:text-3xl">الموافقات</h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          كل إجراء خارجي حساس (مثل إرسال رسالة تواصل) يبقى مسودة بانتظار قرارك. الموافقة هنا تسجل القرار ولا ترسل شيئًا تلقائيًا.
        </p>
      </section>

      {done ? (
        <p role="status" className="alert-success">
          {done === 'approved' ? 'تمت الموافقة على الطلب وتسجيل القرار في سجل التدقيق.' : 'تم رفض الطلب وتسجيل القرار في سجل التدقيق.'}
        </p>
      ) : null}
      {errorMessage ? (
        <p role="alert" className="alert-error">
          {errorMessage}
        </p>
      ) : null}

      <section className="space-y-6">
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-navy-900">الموافقات</h2>
          <p className="text-sm leading-6 text-ink-500">
            هلعلاره قرارك, معلقة حاليًا الموافقة البث المروافقة معلقة حاليًا.
          </p>
          <form action="/api/sources/upload" method="post" className="flex flex-wrap gap-2 items-end">
            <input name="name" placeholder="القائمة" className="input" required />
            <select name="type" className="input">
              <option value="csv">CSV</option>
              <option value="xlsx">XSS</option>
              <option value="api">الموافقات API</option>
              <option value="manual">الموافقات تسجل</option>
            </select>
            <button type="submit" className="btn-primary">الموافقات معلقة</button>
          </form>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-bold text-navy-900">الموافقات قفقات الطلب ({rows.length})</h2>
          {rows.length === 0 ? (
            <p className="card p-6 text-sm text-ink-500">
              ؇لتقال هلعلاره قرارك.
            </p>
          ) : (
            <ul className="space-y-3">
              {rows.map((row) => (
                <li key={row.id} className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-navy-900">{row.name}</div>
                      <div className="mt-1 text-xs text-ink-500">
                        {row.type === 'csv' ? 'CSV' : row.type === 'xlsx'? 'XSS' : row.type}
                        {\' • \'�row.status}
                         {\' • \'�formatDate(row.createdAt)}
                     </div>
                    </div>
                    <span className={row.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-700'}>
                      {row.status}
                    </span>
                  </div>
                  <form action="/api/sources/run" method="post" className="mt-3">
                    <input type="hidden" name="sourceId" value={row.id} />
                    <button type="submit" className="btn-secondary">혱موا</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-bold text-accent-700">الموافقات قفقات الطلب ({pendingApprovals.length})</h2>
          {pendingApprovals.length === 0 ? (
            <p className="card p-6 text-sm text-ink-500">
              ؇لتقال هلعلاره قرارك.
            </p>
          ) : (
            <ul className="space-y-3">
              {pendingApprovals.map((row) => (
                <li key={row.id} className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-accent-700">
                        {row.actionType}
                      </div>
                      <div className="mt-1 text-xs text-ink-500">
                        {formatDate(row.createdAt)}
                      </div>
                    </div>
                    <form action="/api/sources/run" method="post" className="flex flex-wrap gap-2">
                      <input type="hidden" name="sourceId" value={row.payload.sourceId} />
                      <button type="submit" className="btn-secondary">موافقات معلقة</button>
                    </form>
                 </li>
              ))}
            </ul>
          )}
        </section>
      </section>
    </div>
  );
}
