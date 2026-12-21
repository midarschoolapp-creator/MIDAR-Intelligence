import type { Metadata } from 'next';
import { can } from '@madar/core';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getApprovalsData } from '@/lib/queries';
import ApprovalsPanel from './ApprovalsPanel';

export const metadata: Metadata = { title: 'الموافقات — Madar Intelligence' };
export const dynamic = 'force-dynamic';

export default async function ApprovalsPage() {
  const session = await requirePermission('dashboard:read');
  const rows = await getApprovalsData(getDb(), session.tid);
  const canDecide = can(session.role, 'approvals:decide');

  const approvals = rows.map((a) => ({
    id: a.id,
    actionType: a.actionType,
    payload: (a.payload ?? {}) as Record<string, unknown>,
    requestedByAgent: a.requestedByAgent,
    status: a.status,
    createdAt: a.createdAt.toISOString(),
    decidedAt: a.decidedAt ? a.decidedAt.toISOString() : null,
  }));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-ink-900">طابور الموافقات</h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          أي إجراء خارجي حساس (مثل إرسال رسالة تواصل) يبقى طلب موافقة هنا حتى تقرر. قرار «موافقة» يسجّل القرار فقط؛
          لا يوجد إرسال تلقائي من هذه الشاشة.
        </p>
      </section>
      <ApprovalsPanel approvals={approvals} canDecide={canDecide} />
    </div>
  );
}
