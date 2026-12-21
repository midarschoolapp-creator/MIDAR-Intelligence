import type { Metadata } from 'next';
import { and, desc, eq } from 'drizzle-orm';
import { opportunities, organizations } from '@madar/db';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const metadata: Metadata = { title: 'الفرص' };
export const dynamic = 'force-dynamic';

function formatDate(value: Date | number | null | undefined): string {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-YE', { dateStyle: 'medium', timeZone: 'UTC' }).format(d);
}

export default async function OpportunitiesPage() {
  const session = await requirePermission('organizations:read');
  const db = getDb();

  const rows = await db
    .select({
      id: opportunities.id,
      orgId: opportunities.orgId,
      orgName: organizations.name,
      type: opportunities.type,
      description: opportunities.description,
      confidence: opportunities.confidence,
      isSample: opportunities.isSample,
      createdAt: opportunities.createdAt,
    })
    .from(opportunities)
    .innerJoin(organizations, eq(organizations.id, opportunities.orgId))
    .where(eq(opportunities.tenantId, session.tid))
    .orderBy(desc(opportunities.createdAt))
    .limit(200);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-navy-900 sm:text-3xl">الفرص</h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          فرص البيع المحتملة ({rows.length} فرصة). كل فرصة هي استنتاج آلي (is_sample أو needs_review) وليست حقيقة مؤكدة.
        </p>
      </section>

      {rows.length === 0 ? (
        <p className="card p-6 text-sm text-ink-500">
          لا توجد فرص بعد. استخدم العقل المركزي («اكتشاف احتياجات») أو حلل مؤسسة.
        </p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="border-b border-line bg-soft/60 text-ink-500">
              <tr>
                <th className="px-3 py-2 font-medium">المؤسسة</th>
                <th className="px-3 py-2 font-medium">النوع</th>
                <th className="px-3 py-2 font-medium">الوصف</th>
                <th className="px-3 py-2 font-medium">الثقة</th>
                <th className="px-3 py-2 font-medium">الحالة</th>
                <th className="px-3 py-2 font-medium">أُضيف</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0">
                  <td className="px-3 py-2 font-semibold text-ink-900">
                    {r.orgName}
                    {r.isSample ? <span className="ms-1 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700">تجريبية</span> : null}
                  </td>
                  <td className="px-3 py-2 text-ink-700">{r.type}</td>
                  <td className="px-3 py-2 text-ink-700">{r.description}</td>
                  <td className="px-3 py-2 text-ink-700">{r.confidence}%</td>
                  <td className="px-3 py-2 text-ink-700">
                    <span className="rounded-full bg-accent-50 px-2 py-0.5 font-semibold text-accent-700">استنتاج</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-ink-500">{formatDate(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
