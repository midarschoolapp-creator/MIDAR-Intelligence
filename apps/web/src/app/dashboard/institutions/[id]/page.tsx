import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ORG_TYPE_LABELS } from '@madar/agents';
import { can } from '@madar/core';
import { getOrgResearch } from '@madar/research';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getInstitutionDetail } from '@/lib/institutions';
import AnalysisButton from '../AnalysisButton';
import ResearchButton from '../ResearchButton';

export const metadata: Metadata = { title: 'ملف المؤسسة — Madar Intelligence' };
export const dynamic = 'force-dynamic';

const FIELD_LABELS: Record<string, string> = {
  name: 'الاسم',
  type: 'النوع',
  governorate: 'المحافظة',
  district: 'المديرية',
  address: 'العنوان',
  coordinates: 'الإحداثيات',
  website: 'الموقع الإلكتروني',
  phone: 'الهاتف',
  email: 'البريد الإلكتروني',
  duplicate_name: 'تشابه اسم مع مؤسسة أخرى',
};

const STATUS_LABELS: Record<string, string> = {
  verified: 'موثّق (مصدران يتفقان)',
  unverified: 'غير موثّق (مصدر واحد)',
  conflict: 'تعارض يحتاج مراجعة',
  needs_review: 'يحتاج مراجعة',
};

const STATUS_STYLES: Record<string, string> = {
  verified: 'bg-brand-50 text-brand-700',
  unverified: 'bg-black/5 text-ink-700',
  conflict: 'bg-red-50 text-red-700',
  needs_review: 'bg-amber-100 text-amber-800',
};

const CHANNEL_LABELS: Record<string, string> = {
  phone: 'هاتف',
  whatsapp: 'واتساب',
  email: 'بريد إلكتروني',
  website: 'موقع إلكتروني',
  social: 'حساب اجتماعي',
  address: 'عنوان',
};

const RESEARCH_STATUS_LABELS: Record<string, string> = {
  verified_official: 'تم العثور على بيانات تواصل رسمية مؤكدة من أكثر من مصدر',
  single_source: 'وُجدت معلومة تواصل في مصدر واحد وتحتاج إلى تأكيد',
  whatsapp_declared: 'وُجد رقم واتساب معلن',
  phone_only: 'وُجد هاتف على الموقع الرسمي دون معرفة إن كان يستخدم واتساب',
  none_found: 'فُحصت المصادر المتاحة ولم يُعثر على رقم أو بريد',
  extract_failed: 'الصفحات تحتوي بيانات تواصل لكن الاستخراج فشل (خلل تقني لا يعني عدم الوجود)',
  unreachable: 'تعذر الوصول إلى مصدر المؤسسة',
  not_completed: 'لم تكتمل عملية البحث',
};

const RESEARCH_STATUS_STYLES: Record<string, string> = {
  verified_official: 'bg-brand-50 text-brand-700',
  single_source: 'bg-amber-100 text-amber-800',
  whatsapp_declared: 'bg-brand-50 text-brand-700',
  phone_only: 'bg-amber-100 text-amber-800',
  none_found: 'bg-black/5 text-ink-700',
  extract_failed: 'bg-red-50 text-red-700',
  unreachable: 'bg-red-50 text-red-700',
  not_completed: 'bg-black/5 text-ink-700',
};

const EVIDENCE_STATUS_LABELS: Record<string, string> = {
  official_verified: 'مؤكد من مصدرين مستقلين',
  single_source: 'مصدر واحد — يحتاج تأكيدًا',
  declared_whatsapp: 'واتساب معلن',
};

const EVIDENCE_STATUS_STYLES: Record<string, string> = {
  official_verified: 'bg-brand-50 text-brand-700',
  single_source: 'bg-amber-100 text-amber-800',
  declared_whatsapp: 'bg-brand-50 text-brand-700',
};

const SOURCE_KIND_LABELS: Record<string, string> = {
  homepage: 'الصفحة الرئيسية',
  internal_page: 'صفحة داخلية في الموقع',
  official_website: 'الموقع الرسمي',
  search_result: 'نتيجة بحث',
  social: 'صفحة تواصل اجتماعي',
  directory: 'دليل',
  maps: 'خرائط',
};

const FETCH_STATUS_LABELS: Record<string, string> = {
  fetched: 'فُتحت',
  not_found: 'غير موجودة (404)',
  http_error: 'خطأ من الخادم',
  timeout: 'انتهت المهلة',
  network_error: 'تعذر الاتصال',
  robots_disallowed: 'يمنعها robots.txt',
  not_html: 'ليست صفحة HTML',
};

function evidenceKey(channel: string, value: string): string {
  return `${channel}|${channel === 'email' ? value.toLowerCase() : value}`;
}

const VALUE_LABELS: Record<string, Record<string, string>> = {
  type: ORG_TYPE_LABELS,
};

function formatDate(d: Date | string | null): string {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-YE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Aden',
    numberingSystem: 'latn',
  }).format(date);
}

function fieldLabel(field: string): string {
  if (field.startsWith('need:')) return 'احتياج محتمل (استنتاج)';
  return FIELD_LABELS[field] ?? field;
}

export default async function InstitutionPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requirePermission('organizations:read');
  const { id } = await params;
  const db = getDb();
  const detail = await getInstitutionDetail(db, session.tid, id);
  if (!detail) notFound();
  const research = await getOrgResearch(db, session.tid, id);

  const canWrite = can(session.role, 'organizations:write');
  const { org, score } = detail;
  const loc = detail.locations[0];
  const needInferences = detail.inferences.filter((i) => i.field.startsWith('need:'));
  const otherInferences = detail.inferences.filter((i) => !i.field.startsWith('need:'));
  const researchStats = (research.latestRun?.stats ?? {}) as Record<string, number>;
  const evidenceByKey = new Map<string, (typeof research.evidence)[number]>();
  for (const ev of research.evidence) evidenceByKey.set(evidenceKey(ev.channel, ev.value), ev);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="text-xs">
        <Link href="/dashboard/institutions" className="text-brand-700 hover:underline">
          → رجوع إلى المؤسسات
        </Link>
      </div>

      {org.isSample ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          هذه بيانات تجريبية (is_sample=true) وليست بيانات حقيقية. تُستخدم للاختبار فقط.
        </p>
      ) : null}

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-ink-900">{org.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-700">
              <span className="rounded-full bg-brand-50 px-2.5 py-1 text-brand-700">
                {ORG_TYPE_LABELS[org.type as keyof typeof ORG_TYPE_LABELS] ?? org.type}
              </span>
              {loc?.governorate ? (
                <span>
                  {loc.governorate}
                  {loc.district ? ` — ${loc.district}` : ''}
                </span>
              ) : (
                <span className="text-ink-500">الموقع غير محدد</span>
              )}
              {detail.lead ? <span>مرحلة العميل: {detail.lead.stage}</span> : null}
            </div>
            {org.website ? (
              <a href={org.website} target="_blank" rel="noreferrer" dir="ltr" className="mt-2 block break-all text-xs text-brand-600 underline">
                {org.website}
              </a>
            ) : null}
            {org.description ? <p className="mt-2 text-sm leading-6 text-ink-700">{org.description}</p> : null}
          </div>
          {canWrite ? <AnalysisButton orgId={org.id} label={score ? 'إعادة التحليل' : 'تحليل المؤسسة'} /> : null}
        </div>
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-ink-900">البحث عن بيانات التواصل</h2>
            <p className="mt-1 text-xs leading-6 text-ink-500">
              يفتح الموقع الرسمي والصفحات الداخلية (اتصل بنا، من نحن، الإدارة، القبول والتسجيل) ويبحث في الويب
              بصيغ الاسم المختلفة، ثم يستخرج الهاتف والواتساب والبريد والعنوان مع رابط الصفحة والنص الدليل لكل
              معلومة.
            </p>
          </div>
          {canWrite && !research.latestRun ? (
            <ResearchButton orgId={org.id} allowWebsiteInput={!org.website} label="ابدأ التحقيق" />
          ) : null}
        </div>

        {research.latestRun ? (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`rounded-full px-3 py-1 font-semibold ${
                  RESEARCH_STATUS_STYLES[research.latestRun.contactsStatus] ?? 'bg-black/5 text-ink-700'
                }`}
              >
                {RESEARCH_STATUS_LABELS[research.latestRun.contactsStatus] ?? research.latestRun.contactsStatus}
              </span>
              <span className="text-ink-500">
                آخر تحقيق: {formatDate(research.latestRun.finishedAt ?? research.latestRun.startedAt)}
                {research.latestRun.provider ? ` — مزود البحث: ${research.latestRun.provider}` : ''}
              </span>
            </div>
            {research.latestRun.summary ? (
              <p className="text-sm leading-6 text-ink-700">{research.latestRun.summary}</p>
            ) : null}
            <p className="text-[11px] text-ink-500">تم البحث عن هذه المؤسسة مرة واحدة، ولا يتكرر البحث عنها تلقائيًا.</p>
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3 lg:grid-cols-6">
              {[
                ['صفحات فُتحت', researchStats.sourcesFetched ?? 0],
                ['صفحات داخلية', researchStats.internalPagesFetched ?? 0],
                ['صفحات سوشيال', researchStats.socialPagesFetched ?? 0],
                ['نتائج بحث فُتحت', researchStats.searchResultPagesFetched ?? 0],
                ['استعلامات بحث', researchStats.searchQueries ?? 0],
                ['مصادر فشلت', researchStats.sourcesFailed ?? 0],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-xl border border-line bg-surface px-3 py-2">
                  <div className="text-[11px] text-ink-500">{label}</div>
                  <div className="mt-0.5 text-base font-bold text-ink-900">{value}</div>
                </div>
              ))}
            </div>
            {research.latestRun.notes.length > 0 ? (
              <ul className="space-y-1 text-xs leading-5 text-ink-700">
                {research.latestRun.notes.map((n, i) => (
                  <li key={i}>• {n}</li>
                ))}
              </ul>
            ) : null}
            {research.latestRun.queries.length > 0 ? (
              <details className="rounded-xl border border-line bg-surface px-3 py-2 text-xs">
                <summary className="cursor-pointer font-semibold text-ink-900">
                  استعلامات البحث ({research.latestRun.queries.length})
                </summary>
                <ul className="mt-2 space-y-1 text-ink-700">
                  {(research.latestRun.queries as Array<{ query?: string; results?: number; relevant?: number; opened?: number; skippedIrrelevant?: number; error?: string }>).map(
                    (q, i) => (
                      <li key={i} className="break-words">
                        «{q.query}» — نتائج {q.results ?? 0}، مطابقة {q.relevant ?? 0}، فُتح {q.opened ?? 0}
                        {q.error ? ` — فشل: ${q.error}` : ''}
                      </li>
                    ),
                  )}
                </ul>
              </details>
            ) : null}
            {research.sources.length > 0 ? (
              <details className="rounded-xl border border-line bg-surface px-3 py-2 text-xs">
                <summary className="cursor-pointer font-semibold text-ink-900">
                  المصادر التي جُرّبت ({research.sources.length})
                </summary>
                <ul className="mt-2 space-y-2">
                  {research.sources.map((s) => (
                    <li key={s.id} className="rounded-lg border border-line bg-white px-3 py-2">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="rounded bg-black/5 px-1.5 py-0.5 text-ink-700">
                          {SOURCE_KIND_LABELS[s.kind] ?? s.kind}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 ${
                            s.status === 'fetched' ? 'bg-brand-50 text-brand-700' : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {FETCH_STATUS_LABELS[s.status] ?? s.status}
                          {s.httpStatus ? ` (${s.httpStatus})` : ''}
                        </span>
                        {s.title ? <span className="text-ink-700">{s.title}</span> : null}
                      </div>
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noreferrer"
                        dir="ltr"
                        className="mt-1 block break-all text-[11px] text-brand-600 underline"
                      >
                        {s.url}
                      </a>
                      {s.error ? <div className="mt-1 text-[11px] text-red-700">{s.error}</div> : null}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>
        ) : (
          <p className="mt-4 text-sm text-ink-500">
            لم يُجرَ تحقيق بعد لهذه المؤسسة.{' '}
            {canWrite ? 'اضغط «ابدأ التحقيق» لفتح الموقع والبحث عن وسائل التواصل.' : 'اطلب من المحلل أو المالك تشغيل التحقيق.'}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="text-lg font-bold text-ink-900">درجة الملاءمة (استنتاج آلي)</h2>
        {score ? (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <span className="text-3xl font-bold text-ink-900">{score.score}<span className="text-base font-normal text-ink-500">/100</span></span>
              <span
                className={
                  score.score >= 70
                    ? 'rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700'
                    : score.score >= 40
                      ? 'rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-800'
                      : 'rounded-full bg-red-50 px-3 py-1 text-sm font-semibold text-red-700'
                }
              >
                {score.score >= 70 ? 'ملاءمة عالية' : score.score >= 40 ? 'ملاءمة متوسطة' : 'ملاءمة منخفضة'}
              </span>
              <span className="text-xs text-ink-500">
                النموذج: {score.model ?? 'madar-fit-v1'} — آخر تحليل: {formatDate(score.computedAt)}
              </span>
            </div>
            <p className="mt-2 text-xs leading-6 text-ink-500">
              الدرجة استنتاج آلي من قواعد معلنة تعتمد على البيانات المتاحة في قاعدة البيانات فقط، وليست حكمًا على
              جودة المؤسسة. كل سبب أدناه يحمل وزنه ودليله.
            </p>
            <ul className="mt-4 space-y-2">
              {score.reasons.map((r, i) => (
                <li key={`${r.code ?? r.reason}-${i}`} className="rounded-xl border border-black/5 bg-surface px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-ink-900">{r.reason}</span>
                    <span className="flex items-center gap-2 text-xs">
                      <span className={r.weight >= 0 ? 'font-bold text-brand-700' : 'font-bold text-red-700'}>
                        {r.weight >= 0 ? `+${r.weight}` : r.weight}
                      </span>
                      {r.kind === 'inference' ? (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">استنتاج</span>
                      ) : null}
                    </span>
                  </div>
                  {r.evidence ? <p className="mt-1 text-xs leading-5 text-ink-500">{r.evidence}</p> : null}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-2 text-sm text-ink-500">
            لم يُحلَّل هذا المؤسسة بعد. {canWrite ? 'اضغط «تحليل المؤسسة» لحساب الدرجة والاحتياجات المحتملة.' : 'اطلب من المحلل أو المالك تشغيل التحليل.'}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-6">
        <h2 className="text-lg font-bold text-ink-900">احتياجات محتملة (استنتاجات — ليست حقائق)</h2>
        <p className="mt-1 text-xs leading-6 text-ink-700">
          هذه فرضيات آليّة من نوع المؤسسة وبياناتها المتاحة. قد تكون خاطئة، وتحتاج تحققًا بشريًا قبل بناء أي قرار
          عليها.
        </p>
        {needInferences.length > 0 ? (
          <ul className="mt-3 space-y-2">
            {needInferences.map((n) => (
              <li key={n.id} className="rounded-xl border border-amber-200 bg-white px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-ink-900">{n.value.split(' — ')[0]}</span>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                    استنتاج — ثقة {n.confidence}%
                  </span>
                </div>
                <p className="mt-1 text-xs leading-5 text-ink-700">{n.value.split(' — ').slice(1).join(' — ')}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-ink-700">
            لا توجد احتياجات مستنتجة محفوظة بعد. {canWrite ? 'شغّل التحليل من الأعلى.' : ''}
          </p>
        )}
        {otherInferences.length > 0 ? (
          <div className="mt-4 space-y-2">
            <h3 className="text-xs font-semibold text-ink-700">استنتاجات أخرى تحتاج مراجعة</h3>
            {otherInferences.map((n) => (
              <div key={n.id} className="rounded-xl border border-amber-200 bg-white px-4 py-2 text-xs text-ink-700">
                <span className="font-medium text-ink-900">{fieldLabel(n.field)}:</span> {n.value} —{' '}
                <span className="text-amber-800">{STATUS_LABELS[n.status] ?? n.status}</span> (ثقة {n.confidence}%)
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="text-lg font-bold text-ink-900">فرص مقترحة آليًا (استنتاج)</h2>
        <p className="mt-1 text-xs leading-6 text-ink-500">
          كل فرصة هنا فرضية من أعلى الاحتياجات ثقة، وليست صفقة مؤكدة ولا وعدًا بالشراء.
        </p>
        {detail.opportunities.length > 0 ? (
          <ul className="mt-3 space-y-2">
            {detail.opportunities.map((op) => (
              <li key={op.id} className="rounded-xl border border-black/5 bg-surface px-4 py-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="flex-1 text-sm leading-6 text-ink-900">{op.description}</p>
                  <span className="flex items-center gap-2 text-xs">
                    {op.isSample ? (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">تجريبي</span>
                    ) : null}
                    <span className="rounded-full bg-brand-50 px-2 py-0.5 font-semibold text-brand-700">ثقة {op.confidence}%</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-ink-500">لا توجد فرص مقترحة بعد.</p>
        )}
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <h2 className="text-lg font-bold text-ink-900">الحقائق المسجلة ({detail.facts.length})</h2>
        <p className="mt-1 text-xs leading-6 text-ink-500">
          كل حقيقة هنا لها مصدر وتاريخ جلب. «موثّق» يعني أن مصدرين مستقلين اتفقا على القيمة.
        </p>
        {detail.facts.length > 0 ? (
          <>
            {/* بطاقات الجوال */}
            <ul className="mt-3 space-y-2 md:hidden">
              {detail.facts.map((f) => (
                <li key={f.id} className="rounded-xl border border-line bg-surface p-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-ink-500">{fieldLabel(f.field)}</span>
                    <span className={`shrink-0 rounded px-2 py-0.5 text-[11px] ${STATUS_STYLES[f.status] ?? 'bg-black/5 text-ink-700'}`}>
                      {STATUS_LABELS[f.status] ?? f.status}
                    </span>
                  </div>
                  <div className="mt-1 break-words text-sm font-medium text-ink-900" dir={f.field === 'website' ? 'ltr' : undefined}>
                    {VALUE_LABELS[f.field]?.[f.value] ?? f.value}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-500">
                    <span>الثقة: {f.confidence}%</span>
                    <span>المصدر: {f.sourceName ?? '—'}</span>
                    <span>{formatDate(f.verifiedAt ?? f.createdAt)}</span>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-3 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] text-right text-xs">
              <thead className="text-ink-500">
                <tr className="border-b border-black/5">
                  <th className="py-2 pe-3 font-medium">الحقل</th>
                  <th className="py-2 pe-3 font-medium">القيمة</th>
                  <th className="py-2 pe-3 font-medium">الحالة</th>
                  <th className="py-2 pe-3 font-medium">الثقة</th>
                  <th className="py-2 pe-3 font-medium">المصدر</th>
                  <th className="py-2 font-medium">تاريخ الجلب/التوثيق</th>
                </tr>
              </thead>
              <tbody>
                {detail.facts.map((f) => (
                  <tr key={f.id} className="border-b border-black/5 align-top last:border-0">
                    <td className="py-2 pe-3 text-ink-700">{fieldLabel(f.field)}</td>
                    <td className="py-2 pe-3 font-medium text-ink-900" dir={f.field === 'website' ? 'ltr' : undefined}>
                      {VALUE_LABELS[f.field]?.[f.value] ?? f.value}
                    </td>
                    <td className="py-2 pe-3">
                      <span className={`rounded px-2 py-0.5 text-[11px] ${STATUS_STYLES[f.status] ?? 'bg-black/5 text-ink-700'}`}>
                        {STATUS_LABELS[f.status] ?? f.status}
                      </span>
                    </td>
                    <td className="py-2 pe-3 text-ink-700">{f.confidence}%</td>
                    <td className="py-2 pe-3 text-ink-700">{f.sourceName ?? '—'}</td>
                    <td className="py-2 text-ink-500">{formatDate(f.verifiedAt ?? f.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        ) : (
          <p className="mt-3 text-sm text-ink-500">لا توجد حقائق مسجلة لهذه المؤسسة.</p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-black/5 bg-white p-6">
          <h2 className="text-lg font-bold text-ink-900">قنوات التواصل المنشورة ({detail.contacts.length})</h2>
          {detail.contacts.length > 0 ? (
            <ul className="mt-3 space-y-2 text-sm">
              {detail.contacts.map((c, i) => {
                const ev = evidenceByKey.get(evidenceKey(c.channel, c.value));
                return (
                  <li key={`${c.channel}-${c.value}-${i}`} className="rounded-xl bg-surface px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-ink-500">{CHANNEL_LABELS[c.channel] ?? c.channel}</span>
                      <div className="flex flex-wrap items-center gap-2">
                        {ev?.label ? <span className="text-[11px] text-ink-500">{ev.label}</span> : null}
                        {ev?.reviewStatus === 'confirmed' ? (
                          <span className="rounded bg-brand-50 px-2 py-0.5 text-[11px] text-brand-700">أكّده المستخدم</span>
                        ) : null}
                        {ev ? (
                          <span
                            className={`rounded px-2 py-0.5 text-[11px] ${
                              EVIDENCE_STATUS_STYLES[ev.status] ?? 'bg-black/5 text-ink-700'
                            }`}
                          >
                            {EVIDENCE_STATUS_LABELS[ev.status] ?? ev.status}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-1 break-all font-medium text-ink-900" dir="ltr">
                      {c.channel === 'whatsapp' && /^\+\d+$/.test(c.value) ? (
                        <a
                          href={`https://wa.me/${c.value.replace(/^\+/, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-brand-700 underline"
                        >
                          {c.value}
                        </a>
                      ) : (
                        c.value
                      )}
                    </div>
                    {ev ? (
                      <div className="mt-1.5 space-y-1 text-[11px] leading-5 text-ink-500">
                        {ev.evidenceText ? <p className="break-words text-ink-700">«{ev.evidenceText}»</p> : null}
                        <p className="break-all">
                          المصدر: {SOURCE_KIND_LABELS[ev.sourceKind] ?? ev.sourceKind}
                          {ev.platform ? ` (${ev.platform})` : ''} —{' '}
                          <a href={ev.sourceUrl} target="_blank" rel="noreferrer" dir="ltr" className="text-brand-600 underline">
                            {ev.sourceUrl}
                          </a>
                        </p>
                        <p>
                          الثقة: {ev.confidence}% — آخر رصد: {formatDate(ev.lastSeenAt)}
                          {ev.timesSeen > 1 ? ` — ظهر في ${ev.timesSeen} روابط` : ''}
                        </p>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : research.latestRun ? (
            <p className="mt-3 text-sm leading-6 text-ink-700">
              {RESEARCH_STATUS_LABELS[research.latestRun.contactsStatus] ?? 'لا توجد بيانات تواصل مسجلة.'}
              {research.latestRun.contactsStatus === 'none_found'
                ? ' — هذا يعني أن التحقيق فحص المصادر المتاحة فعلًا ولم يجد رقمًا، وليس أن الرقم غير موجود مطلقًا.'
                : ''}
            </p>
          ) : (
            <p className="mt-3 text-sm text-ink-500">
              لا توجد قنوات تواصل مسجلة بعد، ولم يُجرَ تحقيق لهذه المؤسسة. شغّل «ابدأ التحقيق» لفتح الموقع والبحث.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-black/5 bg-white p-6">
          <h2 className="text-lg font-bold text-ink-900">المنافسون والأسعار المنشورة</h2>
          <p className="mt-1 text-xs leading-6 text-ink-500">
            بيانات قطاعية مسجلة من مصادرها؛ تعرض الأسعار المنشورة فقط ولا نخمّن الأسعار.
          </p>
          {detail.competitors.length > 0 ? (
            <ul className="mt-3 space-y-3 text-sm">
              {detail.competitors.map((c) => (
                <li key={c.id} className="rounded-xl border border-black/5 bg-surface px-4 py-3">
                  <div className="font-semibold text-ink-900">{c.name}</div>
                  {c.notes ? <p className="mt-1 text-xs text-ink-500">{c.notes}</p> : null}
                  {c.products.length > 0 ? (
                    <ul className="mt-2 space-y-1 text-xs text-ink-700">
                      {c.products.map((p) => (
                        <li key={p.id}>
                          {p.name}
                          {p.priceText ? ` — ${p.priceText}${p.currency ? ` ${p.currency}` : ''}` : ' — السعر غير منشور'}
                          {p.sourceName ? <span className="text-ink-500"> — المصدر: {p.sourceName}</span> : null}
                          {p.publishedAt ? <span className="text-ink-500"> — {formatDate(p.publishedAt)}</span> : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-xs text-ink-500">لا توجد منتجات أو أسعار مسجلة لهذا المنافس.</p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink-500">لا توجد بيانات منافسين مسجلة لهذا القطاع بعد.</p>
          )}
        </section>
      </div>
    </div>
  );
}
