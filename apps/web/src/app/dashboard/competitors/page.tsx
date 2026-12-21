import type { Metadata } from 'next';
import { can } from '@madar/core';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getCompetitorsData } from '@/lib/queries';
import CompetitorsPanel from './CompetitorsPanel';

export const metadata: Metadata = { title: 'المنافسون — Madar Intelligence' };
export const dynamic = 'force-dynamic';

export default async function CompetitorsPage() {
  const session = await requirePermission('organizations:read');
  const data = await getCompetitorsData(getDb(), session.tid);
  const canWrite = can(session.role, 'organizations:write');

  const competitors = data.competitors.map((c) => ({
    id: c.id,
    name: c.name,
    website: c.website,
    notes: c.notes,
    products: data.products
      .filter((p) => p.competitorId === c.id)
      .map((p) => ({
        id: p.id,
        name: p.name,
        priceText: p.priceText,
        currency: p.currency,
        sourceName: p.sourceName,
        publishedAt: p.publishedAt ? p.publishedAt.toISOString() : null,
      })),
  }));
  const sources = data.sources.map((s) => ({ id: s.id, name: s.name }));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-ink-900">المنافسون والأسعار المنشورة</h1>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          سجل يدوي للمنافسين والمنتجات والأسعار المنشورة فقط. لا نجلب أسعارًا آليًا من مصادر لا تسمح بذلك، ولا نخمّن
          سعرًا غير منشور.
        </p>
      </section>
      {!canWrite ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          دورك يسمح بالعرض فقط. إضافة المنافسين والمنتجات متاحة للمالك والمدير والمحلل.
        </p>
      ) : null}
      <CompetitorsPanel competitors={competitors} sources={sources} canWrite={canWrite} />
    </div>
  );
}
