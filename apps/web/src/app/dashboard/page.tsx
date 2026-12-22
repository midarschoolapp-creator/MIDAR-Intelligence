import type { Metadata } from 'next';
import Link from 'next/link';
import { eq } from 'drizzle-orm';
import { permissionsFor, ROLE_LABELS, can } from '@madar/core';
import { users } from '@madar/db';
import { requireSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getDashboardData } from '@/lib/queries';
import YemenMap from '@/components/YemenMap';
import EmptyState from '@/components/EmptyState';

export const metadata: Metadata = { title: 'لوحة القيادة — Madar Intelligence' };
export const dynamic = 'force-dynamic';

const STAGE_LABELS: Array<[string, string]> = [
  ['new', 'جديد'],
  ['qualified', 'مؤهل'],
  ['contacted', 'تم التواصل'],
  ['meeting', 'اجتماع'],
  ['proposal', 'عرض سعر'],
  ['won', 'فاز'],
  ['lost', 'خسر'],
];

const PHASES = [
  { title: 'هيكل المشروع وقاعدة البيانات والصلاحيات والدخول', done: true },
  { title: 'العقل المركزي ومحادثة الأوامر العربية والوكلاء', done: true },
  { title: 'محركات جمع المصادر والتحقق من البيانات', done: true },
  { title: 'ملفات المؤسسات وتحليل الفرص ودرجة الملاءمة', done: true },
  { title: 'لوحة القيادة وإدارة العملاء والمبيعات والموافقات', done: true },
  { title: 'التشغيل التجريبي على نطاق صغير في اليمن', done: false },
  { title: 'تحسين الأداء والتكاليف والتوسع لقطاع ثانٍ', done: false },
];

function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  const width = max > 0 ? Math.max(4, Math.round((value / max) * 100)) : 0;
  return (
    <div className="flex items-center gap-3 text-xs">
      <span className="w-28 shrink-0 truncate text-ink-700">{label}</span>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-black/5">
        <div className="h-full rounded-full bg-brand-500" style={{ width: `${width}%` }} />
      </div>
      <span className="w-8 text-left font-semibold text-ink-900">{value}</span>
    </div>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const session = await requireSession();
  const { denied } = await searchParams;
  const permissions = permissionsFor(session.role);
  const db = getDb();
  const [me] = await db
    .select({ name: users.name, createdBy: users.createdBy })
    .from(users)
    .where(eq(users.id, session.sub))
    .limit(1);
  let ownerName: string | null = null;
  if (me?.createdBy) {
    const [owner] = await db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, me.createdBy))
      .limit(1);
    ownerName = owner?.name ?? null;
  }
  const greeting = me?.createdBy
    ? `مرحبًا ${me.name}، أهلاً بك مندوبًا لدى ${ownerName ?? 'صاحب الحساب'}.`
    : `مرحبًا ${me?.name ?? ROLE_LABELS[session.role]}.`;
  const data = await getDashboardData(db, session.tid);
  const leadsTotal = Object.values(data.stages).reduce((a, b) => a + b, 0);
  const maxType = data.orgs.byType[0]?.n ?? 0;
  const governorateCounts: Record<string, number> = {};
  for (const g of data.orgs.byGovernorate) governorateCounts[g.key] = g.n;

  const kpis: Array<{ label: string; value: string | number; hint: string; href?: string }> = [
    { label: 'مؤسسات حقيقية', value: data.orgs.real, hint: `تجريبية: ${data.orgs.sample}`, href: '/dashboard/institutions' },
    { label: 'منها محلَّلة', value: data.orgs.scoredOrgs, hint: 'لها درجة ملاءمة محفوظة', href: '/dashboard/institutions' },
    { label: 'أدلة موثّقة', value: data.assertions.verified, hint: `غير موثّقة: ${data.assertions.unverified}`, href: '/dashboard/reports' },
    { label: 'تعارضات للمراجعة', value: data.assertions.conflict + data.assertions.needsReview, hint: 'تحتاج قرارًا بشريًا', href: '/dashboard/reports' },
    { label: 'فرص مقترحة', value: data.opportunities, hint: 'استنتاجات تحتاج تحققًا', href: '/dashboard/opportunities' },
    { label: 'عملاء في الخط', value: leadsTotal, hint: `موافقات معلّقة: ${data.pendingApprovals}`, href: '/dashboard/leads' },
    { label: 'مصادر مسجلة', value: data.sources, hint: 'HDX وWikidata ويدوي', href: '/dashboard/sources' },
    { label: 'التكلفة الإجمالية', value: `${data.totalCostUsd.toFixed(2)}$`, hint: 'الخطة المجانية فقط' },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {denied ? (
        <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          لا تملك صلاحية الوصول إلى الصفحة المطلوبة.
        </p>
      ) : null}

      <section className="midar-navy relative overflow-hidden rounded-3xl px-6 py-7 text-white sm:px-8">
        <div className="absolute -start-10 -top-16 h-44 w-44 rounded-full bg-brand-500/20 blur-2xl" aria-hidden />
        <div className="relative">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] text-brand-200">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-gold-400" />
            Madar Intelligence — من مدار SCHOOL
          </div>
          <h1 className="mt-3 text-2xl font-bold sm:text-3xl">لوحة القيادة</h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-white/75">
            {greeting} هذه نظرة على بيانات مساحة العمل الحقيقية؛ الأرقام تعكس ما هو مسجل في قاعدة البيانات فقط ولا
            تتضمن تقديرات.
          </p>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-2xl border border-line bg-white p-4 transition hover:-translate-y-0.5 lg:p-5">
            <div className="text-xs text-ink-500">{k.label}</div>
            <div className="mt-1 text-xl font-bold text-navy-900 sm:text-2xl">{k.value}</div>
            <div className="mt-1 text-[11px] leading-4 text-ink-500">{k.hint}</div>
            {k.href ? (
              <Link href={k.href} className="mt-1 inline-block py-1 text-xs font-semibold text-brand-700 hover:underline">
                عرض ←
              </Link>
            ) : null}
          </div>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-black/5 bg-white p-6">
          <h2 className="text-lg font-bold text-navy-900">خط المبيعات</h2>
          <p className="mt-1 text-xs text-ink-500">توزيع العملاء المحتملين على المراحل.</p>
          {leadsTotal === 0 ? (
            <EmptyState
              title="لا يوجد عملاء في الخط"
              description="ابدأ بإضافة مؤسسة من صفحة العملاء المحتملين."
              actionLabel="ابدأ"
              actionHref="/dashboard/leads"
            />
          ) : (
            <div className="mt-4 space-y-3">
              {STAGE_LABELS.map(([key, label]) => (
                <Bar key={key} label={label} value={data.stages[key] ?? 0} max={Math.max(1, leadsTotal)} />
              ))}
            </div>
          )}
          <Link href="/dashboard/leads" className="mt-4 inline-block text-sm font-semibold text-brand-700 hover:underline">
            إدارة العملاء المحتملين ←
          </Link>
        </section>

        <section className="rounded-2xl border border-black/5 bg-white p-6">
          <h2 className="text-lg font-bold text-ink-900">المؤسسات حسب النوع</h2>
          {data.orgs.byType.length === 0 ? (
            <EmptyState
              title="لا توجد مؤسسات حقيقية"
              description="ابدأ بجمع البيانات من مصادر البيانات."
              actionLabel="ابدأ"
              actionHref="/dashboard/sources"
            />
          ) : (
            <div className="mt-4 space-y-2.5">
              {data.orgs.byType.map((t) => (
                <Bar key={t.key} label={t.key} value={t.n} max={maxType} />
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="text-lg font-bold text-ink-900">خريطة اليمن — توزيع المؤسسات الحقيقية حسب المحافظة</h2>
        <p className="mt-1 text-xs text-ink-500">
          خريطة تفاعلية لمحافظات اليمن مدمجة في الصفحة. مرّر المؤشر على المحافظة أو اضغط عليها لعرض العدد.
        </p>
        {data.orgs.real === 0 ? (
          <EmptyState
            title="لا توجد مؤسسات حقيقية بعد"
            description="ابدأ بالبحث عن مؤسسات."
            actionLabel="ابدأ"
            actionHref="/dashboard/search"
          />
        ) : (
          <YemenMap counts={governorateCounts} />
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-black/5 bg-white p-6">
          <h2 className="text-lg font-bold text-ink-900">آخر تشغيلات المصادر</h2>
          {data.recentRuns.length === 0 ? (
            <EmptyState
              title="لا توجد تشغيلات بعد"
              description="أضف مصدرًا وشغّل جمع البيانات."
              actionLabel="أضف مصدر"
              actionHref="/dashboard/sources"
            />
          ) : (
            <ul className="mt-4 space-y-2 text-xs">
              {data.recentRuns.map((r, i) => (
                <li key={`${r.startedAt}-${i}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2">
                  <span className="font-mono text-[11px] text-ink-700" dir="ltr">
                    {r.adapterId}
                  </span>
                  <span className="text-ink-500">
                    قرأ {r.recordsSeen} — جديد {r.recordsCreated} —{' '}
                    <span className={r.status === 'succeeded' ? 'text-brand-700' : 'text-red-700'}>
                      {r.status === 'succeeded' ? 'نجح' : r.status === 'failed' ? 'فشل' : r.status}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/dashboard/sources" className="mt-4 inline-block text-sm font-semibold text-brand-700 hover:underline">
            مصادر البيانات ←
          </Link>
        </section>
      </div>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-ink-900">روابط سريعة</h2>
        <div className="flex flex-wrap gap-2 text-sm">
          {[
            ['العقل المركزي', '/dashboard/brain'],
            ['المؤسسات', '/dashboard/institutions'],
            ['العملاء المحتملون', '/dashboard/leads'],
            ['الفرص', '/dashboard/opportunities'],
            ['الموافقات', '/dashboard/approvals'],
            ['المنافسون', '/dashboard/competitors'],
            ['التقارير', '/dashboard/reports'],
            ['الوكلاء والمهام', '/dashboard/agents'],
            ['مصادر البيانات', '/dashboard/sources'],
            ['البحث', '/dashboard/search'],
            ['الحساب', '/dashboard/account'],
          ].map(([label, href]) => (
            <a
              key={href}
              href={href}
              className="rounded-xl border border-brand-100 bg-brand-50 px-3.5 py-2 font-semibold text-brand-700 hover:bg-brand-100"
            >
              {label}
            </a>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-ink-900">حالة المراحل</h2>
        <ul className="space-y-3">
          {PHASES.map((item) => (
            <li key={item.title} className="flex items-center gap-3 text-sm">
              <span
                className={
                  item.done
                    ? 'flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700'
                    : 'flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700'
                }
              >
                {item.done ? '✓' : '…'}
              </span>
              <span className={item.done ? 'text-ink-900' : 'text-ink-500'}>{item.title}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs leading-6 text-ink-500">
          دورك: {ROLE_LABELS[session.role]} — عدد صلاحياتك: {permissions.length}
          {can(session.role, 'agents:run') ? ' — يمكنك تشغيل الوكلاء' : ''}.
        </p>
      </section>
    </div>
  );
}
