import { NextResponse } from 'next/server';
import { and, asc, desc, eq } from 'drizzle-orm';
import { can } from '@madar/core';
import { BudgetExceededError, DEFAULT_DAILY_BUDGET_USD, runBrain } from '@madar/agents';
import { conversations, messages, recordAudit } from '@madar/db';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';

function jsonError(code: string, message: string, status: number) {
  return NextResponse.json({ error: code, message }, { status });
}

export async function GET(): Promise<NextResponse> {
  const session = await getSession();
  if (!session) return jsonError('unauthorized', 'يلزم تسجيل الدخول.', 401);
  if (!can(session.role, 'agents:run')) {
    return jsonError('forbidden', 'لا تملك صلاحية تشغيل الوكلاء.', 403);
  }

  const db = getDb();
  const [conversation] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.tenantId, session.tid), eq(conversations.userId, session.sub)))
    .orderBy(desc(conversations.updatedAt))
    .limit(1);
  if (!conversation) return NextResponse.json({ conversationId: null, messages: [] });

  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversation.id))
    .orderBy(asc(messages.createdAt))
    .limit(100);

  return NextResponse.json({
    conversationId: conversation.id,
    messages: rows.map((m) => ({ id: m.id, role: m.role, content: m.content, meta: m.meta, createdAt: m.createdAt })),
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getSession();
  if (!session) return jsonError('unauthorized', 'يلزم تسجيل الدخول.', 401);
  if (!can(session.role, 'agents:run')) {
    return jsonError('forbidden', 'لا تملك صلاحية تشغيل الوكلاء.', 403);
  }

  let body: { message?: unknown; conversationId?: unknown };
  try {
    body = (await request.json()) as { message?: unknown; conversationId?: unknown };
  } catch {
    return jsonError('bad_request', 'طلب غير صالح.', 400);
  }

  const text = typeof body.message === 'string' ? body.message.trim() : '';
  if (!text) return jsonError('empty', 'اكتب أمرك أولًا.', 400);
  if (text.length > 2000) return jsonError('too_long', 'الأمر طويل جدًا (الحد 2000 حرف).', 400);

  const db = getDb();

  try {
    let conversationId = typeof body.conversationId === 'string' ? body.conversationId : null;

    if (conversationId) {
      const [existing] = await db
        .select({ id: conversations.id })
        .from(conversations)
        .where(
          and(
            eq(conversations.id, conversationId),
            eq(conversations.tenantId, session.tid),
            eq(conversations.userId, session.sub),
          ),
        )
        .limit(1);
      if (!existing) conversationId = null;
    }

    if (!conversationId) {
      const [created] = await db
        .insert(conversations)
        .values({
          tenantId: session.tid,
          userId: session.sub,
          title: text.slice(0, 60),
        })
        .returning({ id: conversations.id });
      conversationId = created.id;
    }

    await db.insert(messages).values({
      tenantId: session.tid,
      conversationId,
      role: 'user',
      content: text,
      meta: {},
    });

    const budgetEnv = Number(process.env.BRAIN_DAILY_BUDGET_USD ?? DEFAULT_DAILY_BUDGET_USD);
    const result = await runBrain(
      { db, tenantId: session.tid, userId: session.sub },
      text,
      { dailyBudgetUsd: Number.isFinite(budgetEnv) && budgetEnv > 0 ? budgetEnv : DEFAULT_DAILY_BUDGET_USD },
    );

    const meta = {
      intent: result.intent,
      agents: result.agents,
      sources: result.sources,
      model: result.model,
      costUsd: result.costUsd,
    };

    await db.insert(messages).values({
      tenantId: session.tid,
      conversationId,
      role: 'assistant',
      content: result.answer,
      meta,
    });

    await db
      .update(conversations)
      .set({ updatedAt: new Date() })
      .where(eq(conversations.id, conversationId));

    await recordAudit(db, {
      tenantId: session.tid,
      actorType: 'user',
      actorId: session.sub,
      action: 'brain.command',
      entityType: 'conversation',
      entityId: conversationId,
      after: { intent: result.intent, agents: result.agents.map((a) => a.key), model: result.model, costUsd: result.costUsd },
    });

    return NextResponse.json({
      conversationId,
      answer: result.answer,
      intent: result.intent,
      agents: result.agents,
      sources: result.sources,
      model: result.model,
      costUsd: result.costUsd,
    });
  } catch (error) {
    if (error instanceof BudgetExceededError) {
      return jsonError(
        'budget',
        `تم الوصول إلى حد التكلفة اليومي (${error.limitUsd}$). جرّب غدًا أو ارفع الحد.`,
        429,
      );
    }
    console.error('brain_failed', error);
    return jsonError('server', 'تعذر تنفيذ الأمر الآن. حاول مرة أخرى.', 500);
  }
}
