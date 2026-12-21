import type { Metadata } from 'next';
import { and, desc, eq } from 'drizzle-orm';
import { leads, organizations } from '@madar/db';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const metadata: Metadata = { title: 'العملاء المحتملون' };
export const dynamic = 'force-dynamic';

const STAGE_LABELS: Record<string, string> = {
  new: 'جديد',
  qualified: 'مؤهل',
  contacted: 'تم التواصل',
  meeting: 'اجتماع',
  proposal: 'عرض',
  won: 'فاز',
  lost: 'خسر',
};

function formatDate(value: Date | number | null | undefined): string {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-YE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(d);
}

export default async function LeadsPage() {
  const session = await requirePermission('leads:read');
  const db = getDb();

  const rows = await db
    .select({
      id: leads.id,
      orgId: leads.orgId,
      orgName: organizations.name,
      stage: leads.stage,
      nextFollowUpAt: leads.nextFollowUpAt,
      ownerUserId: leads.ownerUserId,
      createdAt: leads.createdAt,
      updatedAt: leads.updatedAt,
    })
    .from(leads)
    .innerJoin(organizations, eq(organizations.id, leads.orgId))
    .where(eq(leads.tenantId, session.tid))
    .orderBy(desc(leads.updatedAt))
    .limit(200);

  const stageCounts: Record<string, number> = {};
  for (const r of rows) {
    stageCounts[r.stage] = (stageCounts[r.stage] ?? 0) + 1;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-navy-900 sm:text-3xl">العملاء المحتملون</h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          خط المبيعات (pipeline) — {rows.length} عميل محتمل. المتابعة من «العقل المركزي» («متابعة»).
        </p>
      </section>

      {rows.length === 0 ? (
        <p className="card p-6 text-sm text-ink-500">
          لا توجد عملاء محتملون بعد. أنشئ lead من العقل المركزي أو من ملف مؤسسة.
        </p>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-4">
            {Object.entries(STAGE_LABELS).map(([k, v]) => (
              <div key={k} className="card p-4">
                <div className="text-xs text-ink-500">{v}</div>
                <div className="mt-1 text-2xl font-bold text-navy-900">{stageCounts[k] ?? 0}</div>
              </div>
            ))}
          </div>

          <div className="card overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-line bg-soft/60 text-ink-500">
                <tr>
                  <th className="px-3 py-2 font-medium">المؤسسة</th>
                  <th className="px-3 py-2 font-medium">المرحلة</th>
                  <th className="px-3 py-2 font-medium">المتابعة القادمة</th>
                  <th className="px-3 py-2 font-medium">أُضيف</th>
                  <th className="px-3 py-2 font-medium">آخر تحديث</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-line last:border-0">
                    <td className="px-3 py-2 font-semibold text-ink-900">{r.orgName}</td>
                    <td className="px-3 py-2">
                      <span className="rounded-full bg-brand-50 px-2 py-0.5 font-semibold text-brand-700">
                        {STAGE_LABELS[r.stage] ?? r.stage}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-ink-700">{formatDate(r.nextFollowUpAt)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-ink-500">{formatDate(r.createdAt)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-ink-500">{formatDate(r.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
