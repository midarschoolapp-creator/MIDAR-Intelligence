import type { Metadata } from 'next';
import { can } from '@madar/core';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getLeadsData } from '@/lib/queries';
import LeadsBoard from './LeadsBoard';

export const metadata: Metadata = { title: 'العملاء المحتملون — Madar Intelligence' };
export const dynamic = 'force-dynamic';

export default async function LeadsPage() {
  const session = await requirePermission('leads:read');
  const data = await getLeadsData(getDb(), session.tid);
  const canWrite = can(session.role, 'leads:write');

  const leads = data.leads.map((l) => ({
    id: l.id,
    orgId: l.orgId,
    orgName: l.orgName,
    orgType: l.orgType,
    isSample: l.isSample,
    governorate: l.governorate,
    stage: l.stage,
    ownerName: l.ownerName ?? null,
    nextFollowUpAt: l.nextFollowUpAt ? l.nextFollowUpAt.toISOString() : null,
    updatedAt: l.updatedAt.toISOString(),
  }));
  const activities = data.activities.map((a) => ({
    id: a.id,
    leadId: a.leadId,
    type: a.type,
    summary: a.summary,
    outcome: a.outcome,
    occurredAt: a.occurredAt.toISOString(),
    createdByName: a.createdByName ?? null,
  }));
  const availableOrgs = data.availableOrgs.map((o) => ({ id: o.id, name: o.name, isSample: o.isSample }));

  return (
    <div className="mx-auto max-w-[1200px] space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-ink-900">العملاء المحتملون</h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          خط المبيعات: انقل العميل بين المراحل وسجّل المتابعات (مكالمة، رسالة، اجتماع، ملاحظة). المتابعات سجل داخلي
          ولا ترسل أي شيء خارجيًا. الإرسال الحقيقي يحتاج موافقة من طابور الموافقات.
        </p>
      </section>

      {!canWrite ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          دورك يسمح بالعرض فقط. تعديل المراحل وإضافة المتابعات متاح للمبيعات والمالك والمدير.
        </p>
      ) : null}

      <LeadsBoard leads={leads} activities={activities} availableOrgs={availableOrgs} canWrite={canWrite} />

      {data.activities.length > 0 ? (
        <section className="rounded-2xl border border-black/5 bg-white p-6">
          <h2 className="text-lg font-bold text-ink-900">آخر المتابعات</h2>
          <ul className="mt-3 space-y-2 text-xs text-ink-700">
            {data.activities.slice(0, 15).map((a) => {
              const lead = data.leads.find((l) => l.id === a.leadId);
              return (
                <li key={a.id} className="rounded-lg bg-surface px-3 py-2">
                  <span className="font-semibold text-ink-900">{lead?.orgName ?? 'عميل'}</span>
                  {a.createdByName ? <span className="text-brand-700"> — {a.createdByName}</span> : null} — {a.summary}
                  {a.outcome ? ` — النتيجة: ${a.outcome}` : ''}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
