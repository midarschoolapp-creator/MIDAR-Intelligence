'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export interface LeadCard {
  id: string;
  orgId: string;
  orgName: string;
  orgType: string;
  isSample: boolean;
  governorate: string | null;
  stage: string;
  ownerName: string | null;
  nextFollowUpAt: string | null;
  updatedAt: string;
}

export interface LeadActivity {
  id: string;
  leadId: string;
  type: string;
  summary: string;
  outcome: string | null;
  occurredAt: string;
  createdByName: string | null;
}

const STAGES: Array<{ key: string; label: string }> = [
  { key: 'new', label: 'جديد' },
  { key: 'qualified', label: 'مؤهل' },
  { key: 'contacted', label: 'تم التواصل' },
  { key: 'meeting', label: 'اجتماع' },
  { key: 'proposal', label: 'عرض سعر' },
  { key: 'won', label: 'فاز' },
  { key: 'lost', label: 'خسر' },
];

const ACTIVITY_TYPES: Array<{ key: string; label: string }> = [
  { key: 'call', label: 'مكالمة' },
  { key: 'message', label: 'رسالة' },
  { key: 'email', label: 'بريد' },
  { key: 'meeting', label: 'اجتماع' },
  { key: 'note', label: 'ملاحظة' },
];

function formatDate(d: string | null): string {
  if (!d) return '—';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-YE', { dateStyle: 'medium', timeZone: 'Asia/Aden', numberingSystem: 'latn' }).format(date);
}

function LeadItem({ lead, activities, canWrite }: { lead: LeadCard; activities: LeadActivity[]; canWrite: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [type, setType] = useState('note');
  const [summary, setSummary] = useState('');
  const [followUp, setFollowUp] = useState('');

  async function post(url: string, body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { message?: string };
      if (!res.ok) {
        setError(data.message ?? 'تعذر حفظ التغيير.');
        return false;
      }
      router.refresh();
      return true;
    } catch {
      setError('تعذر الاتصال بالخادم.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-black/5 bg-white p-3 text-sm">
      <Link href={`/dashboard/institutions/${lead.orgId}`} className="font-semibold text-brand-700 hover:underline">
        {lead.orgName}
      </Link>
      <div className="mt-1 flex flex-wrap gap-1 text-[10px]">
        {lead.isSample ? <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">تجريبي</span> : null}
        {lead.governorate ? <span className="text-ink-500">{lead.governorate}</span> : null}
      </div>
      {lead.ownerName ? (
        <div className="mt-1 text-[11px] text-ink-500">المندوب المسؤول: {lead.ownerName}</div>
      ) : null}
      {lead.nextFollowUpAt ? (
        <div className="mt-1 text-[11px] text-ink-500">المتابعة التالية: {formatDate(lead.nextFollowUpAt)}</div>
      ) : null}
      {activities.some((a) => a.createdByName && a.createdByName !== lead.ownerName) ? (
        <div className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-[10px] text-amber-800">
          تم التواصل من قبل: {Array.from(new Set(activities.map((a) => a.createdByName).filter(Boolean))).join('، ')}
        </div>
      ) : null}

      {canWrite ? (
        <div className="mt-2 space-y-1.5">
          <label className="sr-only" htmlFor={`stage-${lead.id}`}>
            مرحلة العميل
          </label>
          <select
            id={`stage-${lead.id}`}
            value={lead.stage}
            disabled={busy}
            onChange={(e) => void post('/api/leads', { orgId: lead.orgId, stage: e.target.value })}
            className="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-[13px] text-ink-900 outline-none focus:border-brand-500"
          >
            {STAGES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="w-full rounded-xl border border-brand-100 bg-brand-50 px-3 py-2 text-[13px] font-semibold text-brand-700"
          >
            {open ? 'إغلاق المتابعة' : 'إضافة متابعة'}
          </button>
          {open ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!summary.trim()) {
                  setError('اكتب ملخص المتابعة.');
                  return;
                }
                const ok = await post('/api/activities', {
                  leadId: lead.id,
                  type,
                  summary: summary.trim(),
                  nextFollowUpAt: followUp || undefined,
                });
                if (ok) {
                  setSummary('');
                  setFollowUp('');
                  setOpen(false);
                }
              }}
              className="space-y-2 rounded-xl border border-line bg-surface p-3"
            >
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                aria-label="نوع المتابعة"
                className="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-[13px]"
              >
                {ACTIVITY_TYPES.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
              <textarea
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                rows={2}
                maxLength={600}
                placeholder="ملخص المتابعة…"
                className="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-[13px]"
              />
              <input
                type="date"
                value={followUp}
                onChange={(e) => setFollowUp(e.target.value)}
                aria-label="موعد المتابعة التالية"
                className="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-[13px]"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-brand-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy ? 'جارٍ الحفظ…' : 'حفظ المتابعة'}
              </button>
            </form>
          ) : null}
        </div>
      ) : null}

      {activities.length > 0 ? (
        <ul className="mt-2 space-y-1 border-t border-black/5 pt-2 text-[11px] text-ink-500">
          {activities.slice(0, 3).map((a) => (
            <li key={a.id}>
              <span className="text-ink-700">{ACTIVITY_TYPES.find((t) => t.key === a.type)?.label ?? a.type}:</span>{' '}
              {a.createdByName ? <span className="font-semibold text-brand-700">{a.createdByName} — </span> : null}
              {a.summary} — {formatDate(a.occurredAt)}
            </li>
          ))}
        </ul>
      ) : null}
      {error ? <p className="mt-1 text-[11px] text-red-700">{error}</p> : null}
    </div>
  );
}

export default function LeadsBoard({
  leads,
  activities,
  availableOrgs,
  canWrite,
}: {
  leads: LeadCard[];
  activities: LeadActivity[];
  availableOrgs: Array<{ id: string; name: string; isSample: boolean }>;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [orgId, setOrgId] = useState(availableOrgs[0]?.id ?? '');
  const [stage, setStage] = useState('new');

  async function addLead(e: React.FormEvent) {
    e.preventDefault();
    if (!orgId || addBusy) return;
    setAddBusy(true);
    setAddError(null);
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId, stage }),
      });
      const data = (await res.json()) as { message?: string };
      if (!res.ok) {
        setAddError(data.message ?? 'تعذر إضافة العميل.');
        return;
      }
      router.refresh();
    } catch {
      setAddError('تعذر الاتصال بالخادم.');
    } finally {
      setAddBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {canWrite ? (
        <form onSubmit={addLead} className="rounded-2xl border border-black/5 bg-white p-4">
          <h2 className="text-sm font-bold text-ink-900">إضافة مؤسسة إلى خط المبيعات</h2>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <select
              value={orgId}
              onChange={(e) => setOrgId(e.target.value)}
              aria-label="المؤسسة"
              className="flex-1 rounded-lg border border-black/10 bg-white px-3 py-2 text-sm text-ink-900"
            >
              {availableOrgs.length === 0 ? <option value="">كل المؤسسات في الخط بالفعل</option> : null}
              {availableOrgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                  {o.isSample ? ' [تجريبي]' : ''}
                </option>
              ))}
            </select>
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value)}
              aria-label="المرحلة"
              className="rounded-lg border border-black/10 bg-white px-3 py-2 text-sm text-ink-900"
            >
              {STAGES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!orgId || addBusy}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {addBusy ? 'جارٍ الإضافة…' : 'إضافة'}
            </button>
          </div>
          {addError ? <p className="mt-2 text-xs text-red-700">{addError}</p> : null}
        </form>
      ) : null}

      {leads.length === 0 ? (
        <p className="rounded-2xl border border-black/5 bg-white p-6 text-sm text-ink-500">
          لا يوجد عملاء في خط المبيعات بعد. أضف مؤسسة من الأعلى أو من ملف المؤسسة.
        </p>
      ) : (
        <div className="overflow-x-auto pb-2">
          <div className="flex min-w-max gap-3">
            {STAGES.map((s) => {
              const items = leads.filter((l) => l.stage === s.key);
              return (
                <div key={s.key} className="w-60 shrink-0 rounded-2xl border border-black/5 bg-surface p-3">
                  <div className="mb-2 flex items-center justify-between text-sm font-bold text-ink-900">
                    <span>{s.label}</span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-xs text-ink-500">{items.length}</span>
                  </div>
                  <div className="space-y-2">
                    {items.map((l) => (
                      <LeadItem
                        key={l.id}
                        lead={l}
                        activities={activities.filter((a) => a.leadId === l.id)}
                        canWrite={canWrite}
                      />
                    ))}
                    {items.length === 0 ? <p className="px-1 text-xs text-ink-500">لا شيء</p> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
