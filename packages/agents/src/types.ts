/**
 * العقود المشتركة لوكلاء Madar Intelligence (المرحلة 3).
 */

import type { Database } from '@madar/db';

/** الوكلاء المتخصصون (8). المنسق (supervisor) منفصل عنهم. */
export const AGENT_KEYS = ['discovery', 'verification', 'analysis', 'competitor', 'needs', 'sales', 'followup', 'bi'] as const;
export type AgentKey = (typeof AGENT_KEYS)[number];

export const AGENT_LABELS: Record<AgentKey, string> = {
  discovery: 'وكيل الاكتشاف والبحث',
  verification: 'وكيل التحقق',
  analysis: 'وكيل التحليل',
  competitor: 'وكيل المنافسين',
  needs: 'وكيل اكتشاف الاحتياجات',
  sales: 'وكيل المبيعات',
  followup: 'وكيل المتابعة',
  bi: 'وكيل ذكاء الأعمال',
};

export const SUPERVISOR_KEY = 'supervisor';
export const SUPERVISOR_LABEL = 'العقل المركزي (المنسق)';

/** محرك التوجيه الحالي: قواعد عربية محلية بدون أي نموذج مدفوع. */
export const BRAIN_MODEL = 'rule-router-v1';

export type ToolEffect = 'read' | 'write' | 'external';

export interface ToolSpec {
  name: string;
  effect: ToolEffect;
  description: string;
}

/** سياق التشغيل: قاعدة البيانات + مساحة العمل + المستخدم. */
export interface BrainContext {
  db: Database;
  tenantId: string;
  userId: string;
}

/** مرجع مصدر تعرضه الإجابة للمستخدم. */
export interface SourceRef {
  label: string;
  detail: string;
  isSample?: boolean;
}

export interface AgentOutput {
  agent: AgentKey;
  summary: string;
  bullets: string[];
  sources: SourceRef[];
}

export type Intent = 'discover' | 'verify' | 'analyze' | 'competitor' | 'needs' | 'draft' | 'followup' | 'report' | 'help';

export interface BrainResult {
  answer: string;
  intent: Intent;
  agents: Array<{ key: AgentKey; label: string; summary: string; runId: string }>;
  sources: SourceRef[];
  model: string;
  costUsd: number;
}

export type OrgTypeDb =
  | 'school'
  | 'university'
  | 'institute'
  | 'training_center'
  | 'language_center'
  | 'quran_center'
  | 'nursery'
  | 'academy'
  | 'other';

export const ORG_TYPE_LABELS: Record<OrgTypeDb, string> = {
  school: 'مدرسة',
  university: 'جامعة',
  institute: 'معهد',
  training_center: 'مركز تدريب',
  language_center: 'مركز لغة',
  quran_center: 'مركز تحفيظ',
  nursery: 'حضانة/روضة',
  academy: 'أكاديمية',
  other: 'أخرى',
};
