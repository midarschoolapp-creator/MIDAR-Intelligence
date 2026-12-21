import type { Database } from './client';
import { auditLog } from './schema';

export interface AuditInput {
  tenantId?: string | null;
  actorType: 'user' | 'agent' | 'system';
  actorId?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  reason?: string | null;
}

/** يسجّل عملية في audit_log. كل عملية كتابة أو إجراء خارجي يجب أن يمر من هنا. */
export async function recordAudit(db: Database, input: AuditInput): Promise<void> {
  await db.insert(auditLog).values({
    tenantId: input.tenantId ?? null,
    actorType: input.actorType,
    actorId: input.actorId ?? null,
    action: input.action,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
    before: input.before ?? null,
    after: input.after ?? null,
    reason: input.reason ?? null,
  });
}
