import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { can } from '@madar/core';
import { competitorProducts, competitors, recordAudit, sources } from '@madar/db';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';

function jsonError(code: string, message: string, status: number) {
  return NextResponse.json({ error: code, message }, { status });
}

/** إضافة منافس أو منتج/سعر منشور له. لا نجلب الأسعار آليًا من أي مصدر غير مسموح. */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getSession();
  if (!session) return jsonError('unauthorized', 'يلزم تسجيل الدخول.', 401);
  if (!can(session.role, 'organizations:write')) {
    return jsonError('forbidden', 'لا تملك صلاحية إدارة بيانات المنافسين.', 403);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError('bad_request', 'طلب غير صالح.', 400);
  }

  const kind = typeof body.kind === 'string' ? body.kind : '';
  const db = getDb();

  if (kind === 'competitor') {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 120) return jsonError('missing', 'اسم المنافس مطلوب (حتى 120 حرفًا).', 400);
    const website = typeof body.website === 'string' && body.website.trim() ? body.website.trim().slice(0, 300) : null;
    const notes = typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim().slice(0, 500) : null;
    const [row] = await db
      .insert(competitors)
      .values({ tenantId: session.tid, sectorKey: 'education', name, website, notes })
      .returning({ id: competitors.id });
    await recordAudit(db, {
      tenantId: session.tid,
      actorType: 'user',
      actorId: session.sub,
      action: 'competitor.created',
      entityType: 'competitor',
      entityId: row.id,
      after: { name },
    });
    return NextResponse.json({ ok: true, id: row.id });
  }

  if (kind === 'product') {
    const competitorId = typeof body.competitorId === 'string' ? body.competitorId.trim() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!competitorId || !name) return jsonError('missing', 'المنافس واسم المنتج مطلوبان.', 400);
    if (name.length > 160) return jsonError('too_long', 'اسم المنتج طويل جدًا.', 400);

    const [comp] = await db
      .select({ id: competitors.id })
      .from(competitors)
      .where(and(eq(competitors.id, competitorId), eq(competitors.tenantId, session.tid)))
      .limit(1);
    if (!comp) return jsonError('not_found', 'المنافس غير موجود.', 404);

    let sourceId: string | null = null;
    if (typeof body.sourceId === 'string' && body.sourceId.trim()) {
      const [src] = await db
        .select({ id: sources.id })
        .from(sources)
        .where(and(eq(sources.id, body.sourceId.trim()), eq(sources.tenantId, session.tid)))
        .limit(1);
      if (!src) return jsonError('bad_source', 'المصدر غير موجود.', 400);
      sourceId = src.id;
    }

    let publishedAt: Date | null = null;
    if (typeof body.publishedAt === 'string' && body.publishedAt.trim()) {
      const d = new Date(body.publishedAt);
      if (Number.isNaN(d.getTime())) return jsonError('bad_date', 'تاريخ النشر غير صالح.', 400);
      publishedAt = d;
    }

    const priceText =
      typeof body.priceText === 'string' && body.priceText.trim() ? body.priceText.trim().slice(0, 120) : null;
    const currency =
      typeof body.currency === 'string' && body.currency.trim() ? body.currency.trim().slice(0, 20) : null;

    const [row] = await db
      .insert(competitorProducts)
      .values({ competitorId, name, priceText, currency, sourceId, publishedAt })
      .returning({ id: competitorProducts.id });
    await recordAudit(db, {
      tenantId: session.tid,
      actorType: 'user',
      actorId: session.sub,
      action: 'competitor.product_added',
      entityType: 'competitor',
      entityId: competitorId,
      after: { productId: row.id, name, priceText },
    });
    return NextResponse.json({ ok: true, id: row.id });
  }

  return jsonError('bad_kind', 'النوع يجب أن يكون competitor أو product.', 400);
}
