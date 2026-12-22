import { can } from '@madar/core';
import { listReviewQueue } from '@madar/research';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { ReviewActions, RecheckButton } from './ReviewActions';

export const dynamic = 'force-dynamic';

const CHANNEL_LABELS: Record<string, string> = {
  phone: 'هاتف',
  whatsapp: 'واتساب',
  email: 'بريد',
  address: 'عنوان',
  social: 'حساب عام',
};

const EVIDENCE_STATUS_LABELS: Record<string, string> = {
  single_source: 'مصدر واحد',
  declared_whatsapp: 'واتساب معلن',
};

const SOURCE_KIND_LABELS: Record<string, string> = {
  homepage: 'الصفحة الرئيسية',
  internal_page: 'صفحة داخلية',
  official_website: 'الموقع الرسمي',
  search_result: 'نتيجة بحث',
  social: 'صفحة تواصل اجتماعي',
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

export default async function ResearchReviewsPage() {
  const session = await requirePermission('organizations:read');
  const canWrite = can(session.role, 'organizations:write');
  const queue = await listReviewQueue(getDb(), session.tid, 100);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink-900">مراجعة بيانات التواصل</h1>
          <p className="mt-1 text-sm leading-6 text-ink-700">
            كل معلومة هنا جاءت من مصدر واحد وتحتاج قرارك: «تأكيد» يبقيها موثقة بشريًا، و«رفض» يزيلها من قنوات التواصل
            ولا تُعاد حتى لو ظهرت في فحص لاحق.
          </p>
          <p className="mt-1 text-xs text-ink-500">
            المعلومة المؤكدة من مصدرين مستقلين لا تظهر هنا لأنها موثقة أصلًا. البحث المجدول يعمل تلقائيًا كل يوم
            الساعة 6 صباحًا بتوقيت صنعاء، لخمس مؤسسات كحد أقصى لم يُبحث فيها من قبل، ولا يتكرر البحث عن أي مؤسسة.
          </p>
        </div>
        {canWrite ? <RecheckButton /> : null}
      </div>

      {queue.length === 0 ? (
        <p className="rounded-2xl border border-black/5 bg-white p-6 text-sm text-ink-500">
          لا توجد بيانات تواصل بانتظار المراجعة حاليًا.
        </p>
      ) : (
        <ul className="space-y-3">
          {queue.map((item) => (
            <li key={item.evidenceId} className="rounded-2xl border border-black/5 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`/dashboard/institutions/${item.orgId}`}
                      className="text-sm font-semibold text-navy-900 hover:text-brand-700 hover:underline"
                    >
                      {item.orgName}
                    </a>
                    <span className="rounded bg-black/5 px-2 py-0.5 text-[11px] text-ink-700">
                      {CHANNEL_LABELS[item.channel] ?? item.channel}
                    </span>
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] text-amber-800">
                      {EVIDENCE_STATUS_LABELS[item.status] ?? item.status}
                    </span>
                  </div>
                  <div className="mt-1.5 break-all text-sm font-medium text-ink-900" dir="ltr">
                    {item.value}
                  </div>
                  {item.label ? <div className="mt-0.5 text-[11px] text-ink-500">{item.label}</div> : null}
                  <div className="mt-2 space-y-1 text-[11px] leading-5 text-ink-500">
                    {item.evidenceText ? <p className="break-words text-ink-700">«{item.evidenceText}»</p> : null}
                    <p className="break-all">
                      المصدر: {SOURCE_KIND_LABELS[item.sourceKind] ?? item.sourceKind}
                      {item.platform ? ` (${item.platform})` : ''} —{' '}
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        dir="ltr"
                        className="text-brand-600 underline"
                      >
                        {item.sourceUrl}
                      </a>
                    </p>
                    <p>
                      أول رصد: {formatDate(item.firstSeenAt)} — آخر رصد: {formatDate(item.lastSeenAt)}
                    </p>
                  </div>
                </div>
                <ReviewActions evidenceId={item.evidenceId} canWrite={canWrite} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
