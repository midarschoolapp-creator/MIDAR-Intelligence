/**
 * مخطط قاعدة البيانات — Madar Intelligence (Cloudflare D1 / SQLite)
 * قاعدة مستقلة تمامًا عن مدار School، وكل شيء داخل Cloudflare (بدون خدمات خارجية).
 *
 * المبادئ:
 * - كل جدول تشغيلي مرتبط بـ tenant_id (تعدد مساحات العمل).
 * - كل معلومة عن مؤسسة تُخزَّن كادعاء (assertion) له مصدر وثقة وتاريخ تحقق.
 * - السجلات المهمة تُعطَّل ولا تُحذف؛ التغييرات تُسجَّل في audit_log.
 *
 * ملاحظات SQLite/D1:
 * - المعرّفات نصية (UUID) تُولَّد في التطبيق.
 * - التواريخ أعداد صحيحة (مللي ثانية منذ epoch) عبر mode: 'timestamp_ms'.
 * - القيم المقيّدة (الأدوار والحالات) أعمدة نصية مع قائمة enum في Drizzle.
 */

import { sql } from 'drizzle-orm';
import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
  primaryKey,
} from 'drizzle-orm/sqlite-core';

const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const createdAt = () =>
  integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);

// ---------------------------------------------------------------------------
// القيم المقيّدة (Enums)
// ---------------------------------------------------------------------------

export const ROLES_DB = ['owner', 'admin', 'analyst', 'sales', 'viewer'] as const;
export const ORG_TYPES_DB = [
  'school',
  'university',
  'institute',
  'training_center',
  'language_center',
  'quran_center',
  'nursery',
  'academy',
  'other',
] as const;
export const SOURCE_KINDS_DB = ['api', 'public_html', 'manual_import', 'official_file'] as const;
export const ASSERTION_KINDS_DB = ['fact', 'inference'] as const;
export const ASSERTION_STATUSES_DB = ['verified', 'unverified', 'conflict', 'needs_review'] as const;
export const CONTACT_CHANNELS_DB = ['phone', 'whatsapp', 'email', 'website', 'social'] as const;
export const LEAD_STAGES_DB = ['new', 'qualified', 'contacted', 'meeting', 'proposal', 'won', 'lost'] as const;
export const ACTIVITY_TYPES_DB = ['call', 'message', 'email', 'meeting', 'note'] as const;
export const APPROVAL_STATUSES_DB = ['pending', 'approved', 'rejected'] as const;
export const JOB_STATUSES_DB = ['queued', 'running', 'succeeded', 'failed', 'cancelled'] as const;
export const RUN_STATUSES_DB = ['running', 'succeeded', 'failed'] as const;
export const ACTOR_TYPES_DB = ['user', 'agent', 'system'] as const;
export const MESSAGE_ROLES_DB = ['user', 'assistant'] as const;

// ---------------------------------------------------------------------------
// المساحات والقطاعات والأسواق
// ---------------------------------------------------------------------------

export const tenants = sqliteTable('tenants', {
  id: id(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  sectorKey: text('sector_key').notNull().default('education'),
  createdAt: createdAt(),
});

export const sectors = sqliteTable('sectors', {
  key: text('key').primaryKey(),
  nameAr: text('name_ar').notNull(),
  description: text('description'),
  /** إعدادات القطاع: أنواع المؤسسات، سماتها، مصادرها، أوزان الاحتياج */
  config: text('config', { mode: 'json' }).$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
});

export const markets = sqliteTable(
  'markets',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    sectorKey: text('sector_key')
      .notNull()
      .references(() => sectors.key),
    country: text('country').notNull().default('YE'),
    governorate: text('governorate'),
    district: text('district'),
    name: text('name').notNull(),
    parentId: text('parent_id'),
    createdAt: createdAt(),
  },
  (t) => [index('markets_tenant_idx').on(t.tenantId, t.governorate, t.district)],
);

// ---------------------------------------------------------------------------
// المستخدمون والصلاحيات
// ---------------------------------------------------------------------------

export const users = sqliteTable('users', {
  id: id(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  /** المستخدم الذي أنشأ هذا الحساب (المالك الذي أضاف المندوب). */
  createdBy: text('created_by'),
  createdAt: createdAt(),
});

/** عضوية المستخدم في مساحة عمل مع دور محدد. */
export const memberships = sqliteTable(
  'memberships',
  {
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ROLES_DB }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.userId] }), index('memberships_user_idx').on(t.userId)],
);

// ---------------------------------------------------------------------------
// المصادر والمؤسسات والأدلة
// ---------------------------------------------------------------------------

export const sources = sqliteTable(
  'sources',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    adapterId: text('adapter_id').notNull(),
    name: text('name').notNull(),
    url: text('url'),
    kind: text('kind', { enum: SOURCE_KINDS_DB }).notNull(),
    termsUrl: text('terms_url'),
    notes: text('notes'),
    lastFetchedAt: integer('last_fetched_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
  },
  (t) => [index('sources_tenant_idx').on(t.tenantId)],
);

/** سجل المحولات المتاحة لمساحة العمل: الحالة والسياسة والعدّادات (المرحلة 4). */
export const sourceRegistry = sqliteTable(
  'source_registry',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    adapterId: text('adapter_id').notNull(),
    name: text('name').notNull(),
    access: text('access').notNull(),
    url: text('url'),
    termsUrl: text('terms_url'),
    license: text('license'),
    automatedExtractionAllowed: integer('automated_extraction_allowed', { mode: 'boolean' }).notNull().default(true),
    checkRobots: integer('check_robots', { mode: 'boolean' }).notNull().default(true),
    rateLimitPerMinute: integer('rate_limit_per_minute').notNull().default(6),
    baseConfidence: integer('base_confidence').notNull().default(60),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    lastRunAt: integer('last_run_at', { mode: 'timestamp_ms' }),
    lastStatus: text('last_status'),
    lastError: text('last_error'),
    totalRuns: integer('total_runs').notNull().default(0),
    totalCreated: integer('total_created').notNull().default(0),
    totalRecords: integer('total_records').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [uniqueIndex('source_registry_tenant_adapter_idx').on(t.tenantId, t.adapterId)],
);

/** كل تشغيل لجمع البيانات: الاستعلام والنتائج والتغطية الصادقة (المرحلة 4). */
export const sourceRuns = sqliteTable(
  'source_runs',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    sourceId: text('source_id').references(() => sources.id, { onDelete: 'set null' }),
    adapterId: text('adapter_id').notNull(),
    query: text('query', { mode: 'json' }).$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('running'),
    recordsSeen: integer('records_seen').notNull().default(0),
    recordsTaken: integer('records_taken').notNull().default(0),
    recordsCreated: integer('records_created').notNull().default(0),
    recordsMatched: integer('records_matched').notNull().default(0),
    skipped: integer('skipped').notNull().default(0),
    assertionsCreated: integer('assertions_created').notNull().default(0),
    assertionsVerified: integer('assertions_verified').notNull().default(0),
    conflicts: integer('conflicts').notNull().default(0),
    needsReview: integer('needs_review').notNull().default(0),
    error: text('error'),
    startedAt: integer('started_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    finishedAt: integer('finished_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
  },
  (t) => [index('source_runs_tenant_idx').on(t.tenantId, t.startedAt)],
);

/** ربط كل سجل خام من مصدر بمؤسسة مع تاريخ الجلب ونوع المطابقة. */
export const sourceRecords = sqliteTable(
  'source_records',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    sourceId: text('source_id')
      .notNull()
      .references(() => sources.id, { onDelete: 'cascade' }),
    externalId: text('external_id').notNull(),
    rawName: text('raw_name').notNull(),
    rawJson: text('raw_json', { mode: 'json' }).$type<Record<string, unknown>>().notNull().default({}),
    rawUrl: text('raw_url'),
    fetchedAt: integer('fetched_at', { mode: 'timestamp_ms' }).notNull(),
    orgId: text('org_id').references(() => organizations.id, { onDelete: 'set null' }),
    /** created = مؤسسة جديدة، merged = دمج مع قائمة، needs_review = اسم مكرر في محافظة أخرى */
    matchType: text('match_type').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('source_records_source_external_idx').on(t.tenantId, t.sourceId, t.externalId),
    index('source_records_org_idx').on(t.orgId),
  ],
);

export const organizations = sqliteTable(
  'organizations',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    sectorKey: text('sector_key')
      .notNull()
      .references(() => sectors.key),
    marketId: text('market_id').references(() => markets.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    nameNormalized: text('name_normalized').notNull(),
    type: text('type', { enum: ORG_TYPES_DB }).notNull().default('other'),
    status: text('status').notNull().default('active'),
    website: text('website'),
    description: text('description'),
    /** 1 للسجلات التجريبية فقط. لا تُعرض على أنها بيانات حقيقية. */
    isSample: integer('is_sample', { mode: 'boolean' }).notNull().default(false),
    createdAt: createdAt(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [
    index('organizations_tenant_idx').on(t.tenantId, t.sectorKey),
    index('organizations_name_idx').on(t.tenantId, t.nameNormalized),
  ],
);

export const orgLocations = sqliteTable(
  'org_locations',
  {
    id: id(),
    orgId: text('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    address: text('address'),
    governorate: text('governorate'),
    district: text('district'),
    latitude: real('latitude'),
    longitude: real('longitude'),
    sourceId: text('source_id').references(() => sources.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('org_locations_org_idx').on(t.orgId)],
);

/** قنوات التواصل العامة المنشورة فقط. لا بيانات شخصية خاصة. */
export const contacts = sqliteTable(
  'contacts',
  {
    id: id(),
    orgId: text('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    channel: text('channel', { enum: CONTACT_CHANNELS_DB }).notNull(),
    value: text('value').notNull(),
    label: text('label'),
    isPublic: integer('is_public', { mode: 'boolean' }).notNull().default(true),
    sourceId: text('source_id').references(() => sources.id, { onDelete: 'set null' }),
    confidence: integer('confidence'),
    verifiedAt: integer('verified_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
  },
  (t) => [
    index('contacts_org_idx').on(t.orgId),
    uniqueIndex('contacts_org_channel_value_idx').on(t.orgId, t.channel, t.value),
  ],
);

export const assertions = sqliteTable(
  'assertions',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    orgId: text('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    field: text('field').notNull(),
    value: text('value').notNull(),
    sourceId: text('source_id').references(() => sources.id, { onDelete: 'set null' }),
    kind: text('kind', { enum: ASSERTION_KINDS_DB }).notNull().default('fact'),
    /** 0-100. الاستنتاج لا يُعرض كحقيقة حتى لو كانت الثقة عالية. */
    confidence: integer('confidence').notNull().default(0),
    status: text('status', { enum: ASSERTION_STATUSES_DB }).notNull().default('unverified'),
    verifiedAt: integer('verified_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
  },
  (t) => [index('assertions_org_field_idx').on(t.orgId, t.field), index('assertions_tenant_idx').on(t.tenantId)],
);

// ---------------------------------------------------------------------------
// المنافسون والفرص والتقييم
// ---------------------------------------------------------------------------

export const competitors = sqliteTable(
  'competitors',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    sectorKey: text('sector_key').notNull(),
    name: text('name').notNull(),
    website: text('website'),
    notes: text('notes'),
    createdAt: createdAt(),
  },
  (t) => [index('competitors_tenant_idx').on(t.tenantId, t.sectorKey)],
);

export const competitorProducts = sqliteTable(
  'competitor_products',
  {
    id: id(),
    competitorId: text('competitor_id')
      .notNull()
      .references(() => competitors.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    priceText: text('price_text'),
    currency: text('currency'),
    sourceId: text('source_id').references(() => sources.id, { onDelete: 'set null' }),
    publishedAt: integer('published_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
  },
  (t) => [index('competitor_products_competitor_idx').on(t.competitorId)],
);

export const opportunities = sqliteTable(
  'opportunities',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    orgId: text('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    description: text('description').notNull(),
    confidence: integer('confidence').notNull().default(0),
    isSample: integer('is_sample', { mode: 'boolean' }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index('opportunities_org_idx').on(t.orgId), index('opportunities_tenant_idx').on(t.tenantId)],
);

export const leadScores = sqliteTable(
  'lead_scores',
  {
    id: id(),
    orgId: text('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    score: integer('score').notNull(),
    /** أسباب الدرجة، لتكون قابلة للتفسير: نص السبب ووزنه ودليله ونوعه */
    reasons: text('reasons', { mode: 'json' })
      .$type<
        Array<{ reason: string; weight: number; evidence?: string; kind?: 'fact' | 'inference'; code?: string }>
      >()
      .notNull()
      .default([]),
    model: text('model'),
    computedAt: integer('computed_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [index('lead_scores_org_idx').on(t.orgId, t.computedAt)],
);

// ---------------------------------------------------------------------------
// المبيعات والمتابعة
// ---------------------------------------------------------------------------

export const leads = sqliteTable(
  'leads',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    orgId: text('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    stage: text('stage', { enum: LEAD_STAGES_DB }).notNull().default('new'),
    ownerUserId: text('owner_user_id').references(() => users.id, { onDelete: 'set null' }),
    nextFollowUpAt: integer('next_follow_up_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [uniqueIndex('leads_tenant_org_idx').on(t.tenantId, t.orgId), index('leads_stage_idx').on(t.tenantId, t.stage)],
);

export const activities = sqliteTable(
  'activities',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    leadId: text('lead_id')
      .notNull()
      .references(() => leads.id, { onDelete: 'cascade' }),
    type: text('type', { enum: ACTIVITY_TYPES_DB }).notNull(),
    summary: text('summary').notNull(),
    outcome: text('outcome'),
    occurredAt: integer('occurred_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('activities_lead_idx').on(t.leadId, t.occurredAt)],
);

// ---------------------------------------------------------------------------
// الوكلاء والموافقات والتكاليف
// ---------------------------------------------------------------------------

export const jobs = sqliteTable(
  'jobs',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    status: text('status', { enum: JOB_STATUSES_DB }).notNull().default('queued'),
    payload: text('payload', { mode: 'json' }).$type<Record<string, unknown>>().notNull().default({}),
    result: text('result', { mode: 'json' }).$type<Record<string, unknown> | null>(),
    error: text('error'),
    createdAt: createdAt(),
    startedAt: integer('started_at', { mode: 'timestamp_ms' }),
    finishedAt: integer('finished_at', { mode: 'timestamp_ms' }),
  },
  (t) => [index('jobs_tenant_status_idx').on(t.tenantId, t.status)],
);

export const agentRuns = sqliteTable(
  'agent_runs',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    agentKey: text('agent_key').notNull(),
    jobId: text('job_id').references(() => jobs.id, { onDelete: 'set null' }),
    status: text('status', { enum: RUN_STATUSES_DB }).notNull().default('running'),
    model: text('model'),
    tokensIn: integer('tokens_in'),
    tokensOut: integer('tokens_out'),
    /** التكلفة بالدولار (عدد عشري) */
    costUsd: real('cost_usd'),
    startedAt: integer('started_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    finishedAt: integer('finished_at', { mode: 'timestamp_ms' }),
  },
  (t) => [index('agent_runs_tenant_idx').on(t.tenantId, t.startedAt)],
);

/** أي إجراء خارجي حساس (إرسال رسالة، تصدير، شراء) يتطلب سجل موافقة. */
export const approvals = sqliteTable(
  'approvals',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    actionType: text('action_type').notNull(),
    payload: text('payload', { mode: 'json' }).$type<Record<string, unknown>>().notNull().default({}),
    requestedByAgent: text('requested_by_agent'),
    status: text('status', { enum: APPROVAL_STATUSES_DB }).notNull().default('pending'),
    decidedByUserId: text('decided_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    decidedAt: integer('decided_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
  },
  (t) => [index('approvals_tenant_status_idx').on(t.tenantId, t.status)],
);

export const usageCosts = sqliteTable(
  'usage_costs',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    model: text('model'),
    tokensIn: integer('tokens_in').notNull().default(0),
    tokensOut: integer('tokens_out').notNull().default(0),
    costUsd: real('cost_usd').notNull().default(0),
    refType: text('ref_type'),
    refId: text('ref_id'),
    createdAt: createdAt(),
  },
  (t) => [index('usage_costs_tenant_idx').on(t.tenantId, t.createdAt)],
);

// ---------------------------------------------------------------------------
// العقل المركزي: المحادثات والرسائل (المرحلة 3)
// ---------------------------------------------------------------------------
export const conversations = sqliteTable(
  'conversations',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    title: text('title').notNull().default('محادثة جديدة'),
    createdAt: createdAt(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [index('conversations_tenant_idx').on(t.tenantId, t.updatedAt)],
);

export const messages = sqliteTable(
  'messages',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    role: text('role', { enum: MESSAGE_ROLES_DB }).notNull(),
    content: text('content').notNull(),
    /** تفاصيل الرد: الوكلاء المستخدمون، معرفات التشغيل، المصادر، التكلفة */
    meta: text('meta', { mode: 'json' }).$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index('messages_conversation_idx').on(t.conversationId, t.createdAt)],
);

// ---------------------------------------------------------------------------
// سجل التدقيق
// ---------------------------------------------------------------------------

export const auditLog = sqliteTable(
  'audit_log',
  {
    id: id(),
    tenantId: text('tenant_id').references(() => tenants.id, { onDelete: 'set null' }),
    actorType: text('actor_type', { enum: ACTOR_TYPES_DB }).notNull(),
    actorId: text('actor_id'),
    action: text('action').notNull(),
    entityType: text('entity_type'),
    entityId: text('entity_id'),
    before: text('before', { mode: 'json' }).$type<Record<string, unknown> | null>(),
    after: text('after', { mode: 'json' }).$type<Record<string, unknown> | null>(),
    reason: text('reason'),
    createdAt: createdAt(),
  },
  (t) => [index('audit_log_tenant_idx').on(t.tenantId, t.createdAt)],
);

// ---------------------------------------------------------------------------
// محرك البحث والتحقيق في بيانات التواصل (المرحلة 6)
// ---------------------------------------------------------------------------

export const RESEARCH_RUN_STATUSES_DB = ['running', 'completed', 'partial', 'extract_failed', 'unreachable', 'failed'] as const;
export const RESEARCH_CONTACTS_STATUSES_DB = [
  'verified_official',
  'single_source',
  'whatsapp_declared',
  'phone_only',
  'none_found',
  'extract_failed',
  'unreachable',
  'not_completed',
] as const;
export const RESEARCH_SOURCE_KINDS_DB = [
  'homepage',
  'internal_page',
  'official_website',
  'search_result',
  'social',
  'directory',
  'maps',
] as const;
export const RESEARCH_SOURCE_STATUSES_DB = [
  'fetched',
  'not_found',
  'http_error',
  'timeout',
  'network_error',
  'robots_disallowed',
  'not_html',
] as const;
export const EVIDENCE_CHANNELS_DB = ['phone', 'whatsapp', 'email', 'address', 'website', 'social', 'other'] as const;
export const EVIDENCE_STATUSES_DB = ['official_verified', 'single_source', 'declared_whatsapp'] as const;
export const CONTACT_REVIEW_STATUSES_DB = ['pending', 'confirmed', 'rejected'] as const;

/** تشغيل تحقيق واحد لمؤسسة: الحالة والعدّادات وأسباب النقص. */
export const researchRuns = sqliteTable(
  'research_runs',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    orgId: text('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    status: text('status', { enum: RESEARCH_RUN_STATUSES_DB }).notNull().default('running'),
    contactsStatus: text('contacts_status', { enum: RESEARCH_CONTACTS_STATUSES_DB }).notNull().default('not_completed'),
    summary: text('summary'),
    queries: text('queries', { mode: 'json' }).$type<unknown[]>().notNull().default([]),
    stats: text('stats', { mode: 'json' }).$type<Record<string, unknown>>().notNull().default({}),
    notes: text('notes', { mode: 'json' }).$type<string[]>().notNull().default([]),
    provider: text('provider'),
    error: text('error'),
    startedAt: integer('started_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    finishedAt: integer('finished_at', { mode: 'timestamp_ms' }),
    createdAt: createdAt(),
  },
  (t) => [index('research_runs_org_idx').on(t.tenantId, t.orgId, t.startedAt)],
);

/** كل مصدر (صفحة موقع، صفحة سوشيال، نتيجة بحث) حاول التحقيق فتحه، مع نتيجته. */
export const researchSources = sqliteTable(
  'research_sources',
  {
    id: id(),
    runId: text('run_id')
      .notNull()
      .references(() => researchRuns.id, { onDelete: 'cascade' }),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    orgId: text('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    kind: text('kind', { enum: RESEARCH_SOURCE_KINDS_DB }).notNull(),
    platform: text('platform'),
    status: text('status', { enum: RESEARCH_SOURCE_STATUSES_DB }).notNull(),
    httpStatus: integer('http_status'),
    title: text('title'),
    depth: integer('depth').notNull().default(0),
    contactHints: integer('contact_hints').notNull().default(0),
    error: text('error'),
    createdAt: createdAt(),
  },
  (t) => [index('research_sources_run_idx').on(t.runId), index('research_sources_org_idx').on(t.tenantId, t.orgId)],
);

/** دليل كل معلومة تواصل: الرابط والصفحة والنص الذي وردت فيه، مع حالتها ودرجة الثقة. */
export const contactEvidence = sqliteTable(
  'contact_evidence',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    orgId: text('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    runId: text('run_id').references(() => researchRuns.id, { onDelete: 'set null' }),
    channel: text('channel', { enum: EVIDENCE_CHANNELS_DB }).notNull(),
    value: text('value').notNull(),
    normalizedValue: text('normalized_value').notNull(),
    label: text('label'),
    sourceKind: text('source_kind', { enum: RESEARCH_SOURCE_KINDS_DB }).notNull(),
    platform: text('platform'),
    sourceUrl: text('source_url').notNull(),
    pageTitle: text('page_title'),
    evidenceText: text('evidence_text'),
    confidence: integer('confidence').notNull().default(0),
    status: text('status', { enum: EVIDENCE_STATUSES_DB }).notNull().default('single_source'),
    /** قرار المراجعة البشرية: pending لم يُراجع، confirmed أكده المستخدم، rejected رفضه */
    reviewStatus: text('review_status', { enum: CONTACT_REVIEW_STATUSES_DB }).notNull().default('pending'),
    reviewedBy: text('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: integer('reviewed_at', { mode: 'timestamp_ms' }),
    timesSeen: integer('times_seen').notNull().default(1),
    firstSeenAt: integer('first_seen_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    lastSeenAt: integer('last_seen_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('contact_evidence_org_channel_value_idx').on(t.tenantId, t.orgId, t.channel, t.normalizedValue),
    index('contact_evidence_org_idx').on(t.orgId),
  ],
);

export type ResearchRun = typeof researchRuns.$inferSelect;
export type ResearchSource = typeof researchSources.$inferSelect;
export type ContactEvidence = typeof contactEvidence.$inferSelect;

// ---------------------------------------------------------------------------
// أنواع الاستخدام (للتصدير)
// ---------------------------------------------------------------------------

export type Tenant = typeof tenants.$inferSelect;
export type User = typeof users.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
export type Organization = typeof organizations.$inferSelect;
export type Assertion = typeof assertions.$inferSelect;
export type Lead = typeof leads.$inferSelect;
export type Approval = typeof approvals.$inferSelect;
export type Job = typeof jobs.$inferSelect;
export type AgentRun = typeof agentRuns.$inferSelect;
export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
