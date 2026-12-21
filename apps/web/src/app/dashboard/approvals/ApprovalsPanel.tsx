'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export interface ApprovalItem {
  id: string;
  actionType: string;
  payload: Record<string, unknown>;
  requestedByAgent: string | null;
  status: string;
  createdAt: string;
  decidedAt: string | null;
}

function formatDate(d: string | null): string {
  if (!d) return '—';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-YE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Aden',
    numberingSystem: 'latn',
  }).format(date);
}

export default function ApprovalsPanel({
  approvals,
  canDecide,
}: {
  approvals: ApprovalItem[];
  canDecide: boolean;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(id: string, decision: 'approved' | 'rejected') {
    if (busyId) return;
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch('/api/approvals/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: id, decision }),
      });
      const data = (await res.json()) as { message?: string };
      if (!res.ok) {
        setError(data.message ?? 'تعذر تسجيل القرار.');
        return;
      }
      router.refresh();
    } catch {
      setError('تعذر الاتصال بالخادم.');
    } finally {
      setBusyId(null);
    }
  }

  if (approvals.length === 0) {
    return (
      <p className="rounded-2xl border border-black/5 bg-white p-6 text-sm text-ink-500">
        لا توجد طلبات موافقة بعد. تُنشأ الطلبات عندما يطلب وكيل المبيعات مسودة تواصل.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {approvals.map((a) => {
        const draft = typeof a.payload.draft === 'string' ? a.payload.draft : null;
        const orgName = typeof a.payload.orgName === 'string' ? a.payload.orgName : null;
        const channel = typeof a.payload.channel === 'string' ? a.payload.channel : null;
        return (
          <article key={a.id} className="rounded-2xl border border-black/5 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-ink-900">
                  {a.actionType === 'outreach.send' ? 'إرسال رسالة تواصل' : a.actionType}
                  {orgName ? ` — ${orgName}` : ''}
                </div>
                <div className="mt-1 text-xs text-ink-500">
                  أنشأه: {a.requestedByAgent ?? '—'} — تاريخ الطلب: {formatDate(a.createdAt)}
                  {channel ? ` — القناة: ${channel}` : ''}
                </div>
              </div>
              <span
                className={
                  a.status === 'pending'
                    ? 'rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800'
                    : a.status === 'approved'
                      ? 'rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700'
                      : 'rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700'
                }
              >
                {a.status === 'pending' ? 'بانتظار القرار' : a.status === 'approved' ? 'موافق عليه' : 'مرفوض'}
              </span>
            </div>

            {draft ? (
              <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-black/5 bg-surface p-4 text-sm leading-6 text-ink-900">
                {draft}
              </pre>
            ) : (
              <pre className="mt-3 overflow-x-auto rounded-xl border border-black/5 bg-surface p-3 text-xs text-ink-700" dir="ltr">
                {JSON.stringify(a.payload, null, 2)}
              </pre>
            )}

            {a.status === 'pending' && canDecide ? (
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyId === a.id}
                  onClick={() => void decide(a.id, 'approved')}
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50"
                >
                  {busyId === a.id ? 'جارٍ التسجيل…' : 'موافقة'}
                </button>
                <button
                  type="button"
                  disabled={busyId === a.id}
                  onClick={() => void decide(a.id, 'rejected')}
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                >
                  رفض
                </button>
              </div>
            ) : null}
            {a.status === 'pending' && !canDecide ? (
              <p className="mt-3 text-xs text-ink-500">قرار الموافقة متاح للمالك أو المدير فقط.</p>
            ) : null}
            {a.decidedAt ? (
              <p className="mt-2 text-xs text-ink-500">تاريخ القرار: {formatDate(a.decidedAt)}</p>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
