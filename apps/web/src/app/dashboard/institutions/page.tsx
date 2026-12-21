import type { Metadata } from 'next';
import { and, desc, eq, sql } from 'drizzle-orm';
import { organizations, orgLocations, contacts } from '@madar/db';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const metadata: Metadata = { title: 'المؤسسات' };
export const dynamic = 'force-dynamic';

const TYPE_LABELS: Record<string, string> = {
  school: 'مدرسة',
  university: 'جامعة',
  institute: 'معهد',
  training_center: 'مركز تدريب',
  language_center: 'مركز لغة',
  quran_center: 'مركز تحفيظ',
  nursery: 'حضانة/روضة',
  academy: 'أكاديمية',
  other: 'أخرى',
};

function formatDate(value: Date | number | null | undefined): string {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-YE', { dateStyle: 'medium', timeZone: 'UTC' }).format(d);
}

export default async function InstitutionsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; gov?: string }>;
}) {
  const session = await requirePermission('organizations:read');
  const { type, gov } = await searchParams;
  const db = getDb();

  const filters = [eq(organizations.tenantId, session.tid)];
  if (type) filters.push(eq(organizations.type, type as (typeof organizations.type)['_']['data']));
  if (gov) filters.push(eq(orgLocations.governorate, gov));

  const rows = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      type: organizations.type,
      status: organizations.status,
      website: organizations.website,
      description: organizations.description,
      isSample: organizations.isSample,
      governorate: orgLocations.governorate,
      district: orgLocations.district,
      createdAt: organizations.createdAt,
    })
    .from(organizations)
    .leftJoin(orgLocations, eq(orgLocations.orgId, organizations.id))
    .where(and(...filters))
    .orderBy(desc(organizations.createdAt))
    .limit(200);

  // عدد قنوات التواصل لكل مؤسسة.
  const contactCounts = await db
    .select({ orgId: contacts.orgId, n: sql<number>`count(*)` })
    .from(contacts)
    .groupBy(contacts.orgId);
  const contactMap = new Map(contactCounts.map((r) => [r.orgId, Number(r.n)]));

  const total = rows.length;
  const realCount = rows.filter((r) => !r.isSample).length;
  const sampleCount = rows.filter((r) => r.isSample).length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-navy-900 sm:text-3xl">المؤسسات</h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          المؤسسات المكتشفة في مساحة العمل ({total} مؤسسة: {realCount} حقيقية، {sampleCount} تجريبية). التقييم والتحليل من «العقل المركزي».
        </p>
      </section>

      <form method="get" className="card flex flex-wrap gap-3 p-4">
        <div>
          <label className="label">النوع</label>
          <select name="type" defaultValue={type ?? ''} className="input">
            <option value="">الكل</option>
            {Object.entries(TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">المحافظة</label>
          <input name="gov" defaultValue={gov ?? ''} className="input" placeholder="صنعاء" />
        </div>
        <div className="flex items-end">
          <button type="submit" className="btn btn-primary">تصفية</button>
        </div>
      </form>

      {rows.length === 0 ? (
        <p className="card p-6 text-sm text-ink-500">
          لا توجد مؤسسات. شغّل محركات الجمع من «مصادر البيانات» أو استورد ملفًا.
        </p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="border-b border-line bg-soft/60 text-ink-500">
              <tr>
                <th className="px-3 py-2 font-medium">الاسم</th>
                <th className="px-3 py-2 font-medium">النوع</th>
                <th className="px-3 py-2 font-medium">المحافظة</th>
                <th className="px-3 py-2 font-medium">المديرية</th>
                <th className="px-3 py-2 font-medium">قنوات التواصل</th>
                <th className="px-3 py-2 font-medium">الموقع</th>
                <th className="px-3 py-2 font-medium">الحالة</th>
                <th className="px-3 py-2 font-medium">أُضيف</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0">
                  <td className="px-3 py-2 font-semibold text-ink-900">
                    {r.name}
                    {r.isSample ? <span className="ms-1 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700">تجريبية</span> : null}
                  </td>
                  <td className="px-3 py-2 text-ink-700">{TYPE_LABELS[r.type] ?? r.type}</td>
                  <td className="px-3 py-2 text-ink-700">{r.governorate ?? '—'}</td>
                  <td className="px-3 py-2 text-ink-700">{r.district ?? '—'}</td>
                  <td className="px-3 py-2 text-ink-700">{contactMap.get(r.id) ?? 0}</td>
                  <td className="px-3 py-2">
                    {r.website ? (
                      <a href={r.website} target="_blank" rel="noreferrer" dir="ltr" className="text-brand-700 underline">
                        {r.website}
                      </a>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-3 py-2 text-ink-700">{r.status}</td>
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
