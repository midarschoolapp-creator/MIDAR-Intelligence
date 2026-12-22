import type { Metadata } from 'next';
import { and, asc, desc, eq } from 'drizzle-orm';
import { conversations, messages } from '@madar/db';
import { requirePermission } from '@/lib/auth';
import { getDb } from '@/lib/db';
import Chat, { type UiMessage } from './Chat';

export const metadata: Metadata = { title: 'العقل المركزي — Madar Intelligence' };
export const dynamic = 'force-dynamic';

export default async function BrainPage() {
  const session = await requirePermission('agents:run');
  const db = getDb();

  const [conversation] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(and(eq(conversations.tenantId, session.tid), eq(conversations.userId, session.sub)))
    .orderBy(desc(conversations.updatedAt))
    .limit(1);

  let initialMessages: UiMessage[] = [];
  if (conversation) {
    const rows = await db
      .select({ id: messages.id, role: messages.role, content: messages.content })
      .from(messages)
      .where(eq(messages.conversationId, conversation.id))
      .orderBy(asc(messages.createdAt))
      .limit(100);
    initialMessages = rows.map((r) => ({ id: r.id, role: r.role, content: r.content }));
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section>
        <h1 className="text-2xl font-bold text-ink-900">العقل المركزي</h1>
        <p className="mt-2 text-sm text-ink-500">
          اكتب أمرك بالعربية. يفهمه المنسق، يوزعه على الوكلاء المتخصصين، ويعيد الإجابة مع مصادرها.
        </p>
      </section>

      <Chat initialConversationId={conversation?.id ?? null} initialMessages={initialMessages} />
    </div>
  );
}
