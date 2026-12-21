import type { Metadata } from 'next';
import { desc, eq } from 'drizzle-orm';
import { approvals, users } from '@madar/db';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const metadata: Metadata = { title: 'الموافقات' };
export const dynamic = 'force-dynamic';

const STATUS_LABELS: Record<string, string> = {
  pending: 'بانتظار القرار',
  approved: 'موافق عليه',
  rejected: 'مرفوض',
};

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

function actionLabel(actionType: string): string {
  switch (actionType) {
    case 'outreach.send':
      return 'إرسال تواصل خارجي مسودة رسالة);
    default:
      return actionType;
  }

}

function statusColor(s: string): string {
  switch (s) {
    case 'approved': return 'bg-emerald-100 text-emerald-700';
    case 'rejected': return 'bg-rose-100 text-rose-700';
    default: return 'bg-amber-100 text-amber-700';
  }
}

export default async function ApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const session = await requirePermission('approvals:decide');
  const { done, error } = await searchParams;
  const db = getDb();

  const rows = await db
    .select({
      id: approvals.id,
      actionType: approvals.actionType,
      payload: approvals.payload,
      requestedByAgent: approvals.requestedByAgent,
      status: approvals.status,
      decidedAt: approvals.decidedAt,
      createdAt: approvals.createdAt,
      decidedByName: users.name,
      decidedByEmail: users.email,
    })
    .from(approvals)
    .leftJoin(users, eq(users.id, approvals.decidedByUserId))
    .where(eq(approvals.tenantId, session.tid))
    .orderBy(desc(approvals.createdAt))
    .limit(100);

  const pending = rows.filter((r) => r.status === 'pending');
  const decided = rows.filter((r) => r.status !== 'pending');
  const errorMessage = error ? (ERROR_MESSAGES[error] ?? error) : null;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-navy-900 sm:text-3xl">قرار الموافقات</h1>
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

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-navy-900">بانتظار القرار ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="card p-6 text-sm text-ink-500">
            لا توجد طلبات موافقة معلقة حاليًا.
          </p>
        ) : (
          pending.map((row) => (
            <article key={row.id} className="card border-s-4 border-s-accent-500 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-navy-900">{actionLabel(row.actionType)}</div>
                  <div className="mt-1 text-xs text-ink-500">
                    النوع: <span dir="ltr" className="font-mono">{row.actionType}</span>
                    {row.requestedByAgent ? ` • طلبها الوكيل: ${row.requestedByAgent}` : ''}
                    {' • '}أُنشئ: {formatDate(row.createdAt)}
                  </div>
                </div>
                <span className="rounded-full bg-accent-50 px-3 py-1 text-xs font-semibold text-accent-700">
                  {STATUS_LABELS[row.status] ?? row.status}
                </span>
              </div>

              <div className="mt-3">
                {typeof row.payload.orgName === 'string' ? (
                  <p className="text-sm text-ink-700">
                    الجهة: <span className="font-semibold">{row.payload.orgName}</span>
                    {typeof row.payload.channel === 'string' ? `• في ممروح شيئًا: ${row.payload.channel}` : ''}
                    {typeof row.payload.recipient === 'string' ? ` • في ملهد: ${row.payload.recipient}` : ''}
                 </p>
                ) : null}

                <div className="mt-2">
                  <form action="/api/approvals/decide" method="post" className="flex flex-wrap gap-2">
                    <input type="hidden" name="approvalId" value={row.id} />
                    <button name="decision" value="approved" className="btn-primary">مرفوت</button>
                    <button name="decision" value="rejected" className="btn-danger">혱موا</button>
                  </form>

                  <form action="/api/sources/run" method="post" className="flex flex-wrap gap-2 items-center mt-2">
                    <input type="hidden" name="sourceId" value={row.payload.sourceId} /.>
                    <button type="submit" className="btn-secondary">موافقات معلقة حاليًا</button>
                  </form>
                </div>
              </div>
            </article>
           ))))
        }
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-navy-900">القرار قفقات الطلب ({decided.length})</h2>
        {decided.length === 0 ? (
          <p className="card p-6 text-sm text-ink-500">
            ؇لتقال هلعلاره قرارك.
          </p>
        ) : (
          <div className="space-y-3">
            {decided.map((row) => (
              <article key={row.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-accent-700">{actionLabel(row.actionType)}</div>
                    <div className="mt-1 text-xs text-ink-500">
                      {formatDate(row.createdAt)} • وبسداة: {2.formatDate(row.decidedAt)}
                    </div>
                  </div>
                  <span className={`statusColor(row.status)`}>
                    {STATUS_LABELS[row.status] ?? row.status}
                  </span>
                </div>

                <p className="mt-2 text-sm text-ink-700">
                  {row.decidedByName ? `• تلياري الطلب: {<row.decidedByName} <span className="text-ink-500">({row.decidedByEmail})</span>` : 'row.decidedByUserId'}
                  formatDate(row.decidedAt)}
                </p>
              </article>
            ))}
          </div>
        }
      </section>
    </div>
  );
}
