/**
 * الوكلاء المتخصصون — تنفيذ المرحلة الثالثة.
 * كل وكيل يستخدم أدوات محددة مسبقًا فقط، ويعيد إجابة منظمة مع مصادرها.
 * الاستنتاجات تُوسم دائمًا كاستنتاج، والإجراء الخارجي يبقى طلب موافقة فقط.
 */

import type { BrainContext, AgentKey, AgentOutput, SourceRef } from './types';
import { AGENT_LABELS, BRAIN_MODEL, ORG_TYPE_LABELS } from './types';
import type { Slots } from './router';
import {
  findDuplicates,
  getOrgProfile,
  getReviewQueue,
  getStatsOverview,
  listSources,
  requestApproval,
  saveScore,
  searchOrgs,
  type OrgRow,
} from './tools';

const DB_SOURCE: SourceRef = { label: 'قاعدة بيانات Madar Intelligence', detail: 'جدول organizations (مؤسسات مساحة العمل)' };

function orgSource(org: OrgRow): SourceRef {
  return {
    label: org.name,
    detail: org.isSample ? 'بيانات تجريبية (is_sample=true) — ليست بيانات حقيقية' : 'قاعدة بيانات Madar Intelligence',
    isSample: org.isSample,
  };
}

async function discoveryAgent(ctx: BrainContext, slots: Slots): Promise<AgentOutput> {
  const rows = await searchOrgs(ctx, {
    governorate: slots.governorate,
    orgType: slots.orgType,
    keyword: slots.keyword,
    limit: 10,
  });

  if (rows.length === 0) {
    return {
      agent: 'discovery',
      summary: 'لا توجد مؤسسات مطابقة في قاعدة البيانات حاليًا. لتعبئة البيانات شغّل مصدرًا من صفحة «مصادر البيانات» (HDX أو Wikidata أو ملف يدوي).',
      bullets: [
        slots.governorate ? `المحافظة المطلوبة: ${slots.governorate}` : 'لم تُحدَّد محافظة.',
        slots.orgType ? `النوع: ${ORG_TYPE_LABELS[slots.orgType]}` : 'لم يُحدَّد نوع المؤسسة.',
        'لا تُعرض أي بيانات غير موجودة، ولا يُدّعى وجود تغطية لمصدر غير موصول. صفحة «مصادر البيانات» تعرض ما تم جمعه وما لم يُغطَّ بعد.'
      ],
      sources: [DB_SOURCE],
    };
  }

  const bullets = rows.map(
    (o) =>
      `${o.name} — ${ORG_TYPE_LABELS[o.type]}${o.governorate ? ` — ${o.governorate}` : ''}${o.isSample ? ' [بيانات تجريبية]' : ''}`,
  );
  const sampleCount = rows.filter((o) => o.isSample).length;
  const realCount = rows.length - sampleCount;
  return {
    agent: 'discovery',
    summary: `عُثر على ${rows.length} مؤسسة مطابقة (حقيقية: ${realCount}، تجريبية: ${sampleCount}).`,
    bullets,
    sources: rows.map(orgSource),
  };
}

async function verificationAgent(ctx: BrainContext, slots: Slots): Promise<AgentOutput> {
  const [duplicates, reviewQueue] = await Promise.all([findDuplicates(ctx), getReviewQueue(ctx)]);
  const pending = (reviewQueue.unverified ?? 0) + (reviewQueue.needs_review ?? 0) + (reviewQueue.conflict ?? 0);
  const bullets: string[] = [];
  if (duplicates.length > 0) {
    for (const d of duplicates.slice(0, 10)) bullets.push(`اسم مكرر: ${d.nameNormalized} (${d.count} سجلات)`);
  } else {
    bullets.push('لا توجد أسماء مؤسسية مكررة حاليًا.');
  }
  bullets.push(
    `الأدلة: موثقة ${reviewQueue.verified ?? 0}، غير موثقة ${reviewQueue.unverified ?? 0}، تحتاج مراجعة ${reviewQueue.needs_review ?? 0}، متعارضة ${reviewQueue.conflict ?? 0}.`,
  );
  if (slots.governorate) bullets.push(`نطاق الطلب: محافظة ${slots.governorate} (الفحص الحالي على كامل مساحة العمل).`);

  return {
    agent: 'verification',
    summary:
      duplicates.length > 0 || pending > 0
        ? 'توجد عناصر تحتاج مراجعة بشرية قبل اعتبارها حقائق.'
        : 'لا توجد تكرارات أو أدلة معلّقة تحتاج مراجعة.',
    bullets,
    sources: [
      { label: 'قاعدة بيانات Madar Intelligence', detail: 'جدولا organizations و assertions' },
    ],
  };
}

function scoreOrg(profile: NonNullable<Awaited<ReturnType<typeof getOrgProfile>>>) {
  const reasons: Array<{ reason: string; weight: number }> = [];
  let score = 0;
  if (profile.location?.governorate) {
    score += 15;
    reasons.push({ reason: `الموقع محدد (${profile.location.governorate})`, weight: 15 });
  }
  if (profile.contacts.length > 0) {
    score += 25;
    reasons.push({ reason: `توجد ${profile.contacts.length} قناة تواصل منشورة`, weight: 25 });
  }
  if (profile.org.website) {
    score += 15;
    reasons.push({ reason: 'الموقع الإلكتروني متوفر', weight: 15 });
  }
  if (profile.org.description) {
    score += 15;
    reasons.push({ reason: 'يوجد وصف للمؤسسة', weight: 15 });
  }
  if (profile.assertions.length > 0) {
    score += 10;
    reasons.push({ reason: `عدد الأدلة المسجلة ${profile.assertions.length}`, weight: 10 });
  }
  if (profile.opportunities.length > 0) {
    score += 20;
    reasons.push({ reason: `توجد ${profile.opportunities.length} فرصة مسجلة`, weight: 20 });
  }
  if (reasons.length === 0) reasons.push({ reason: 'لا توجد بيانات كافية للتقييم', weight: 0 });
  return { score: Math.min(100, score), reasons };
}

async function pickOrg(ctx: BrainContext, slots: Slots): Promise<OrgRow | null> {
  const byKeyword = slots.keyword
    ? await searchOrgs(ctx, { keyword: slots.keyword, governorate: slots.governorate, orgType: slots.orgType, limit: 5 })
    : [];
  if (byKeyword.length > 0) return byKeyword[0];
  const rows = await searchOrgs(ctx, { governorate: slots.governorate, orgType: slots.orgType, limit: 2 });
  if (rows.length === 1) return rows[0];
  return null;
}

async function analysisAgent(ctx: BrainContext, slots: Slots): Promise<AgentOutput> {
  const org = await pickOrg(ctx, slots);
  if (!org) {
    return {
      agent: 'analysis',
      summary: 'لم أجد مؤسسة محددة لتحليلها. اكتب اسم المؤسسة في الأمر (مثال: «حلل مدرسة النور»).',
      bullets: ['التقييم يحتاج مؤسسة موجودة في قاعدة البيانات.', 'لا تُختلق ملفات لمؤسسات غير مسجلة.'],
      sources: [DB_SOURCE],
    };
  }

  const profile = await getOrgProfile(ctx, { orgId: org.id });
  if (!profile) {
    return {
      agent: 'analysis',
      summary: 'تعذر قراءة ملف المؤسسة.',
      bullets: [],
      sources: [DB_SOURCE],
    };
  }

  const { score, reasons } = scoreOrg(profile);
  await saveScore(ctx, { orgId: org.id, score, reasons, model: 'heuristic-v1' });

  const bullets: string[] = [];
  bullets.push(`النوع: ${ORG_TYPE_LABELS[profile.org.type]}${profile.org.isSample ? ' [بيانات تجريبية]' : ''}`);
  if (profile.location?.governorate) {
    bullets.push(`الموقع: ${profile.location.governorate}${profile.location.district ? ` — ${profile.location.district}` : ''}`);
  }
  bullets.push(`قنوات التواصل المنشورة: ${profile.contacts.length}`);
  if (profile.org.website) bullets.push(`الموقع الإلكتروني: ${profile.org.website}`);
  if (profile.assertions.length > 0) {
    const verified = profile.assertions.filter((a) => a.status === 'verified').length;
    bullets.push(`الأدلة: ${profile.assertions.length} (موثقة: ${verified}).`);
  }
  if (profile.opportunities.length > 0) {
    for (const op of profile.opportunities.slice(0, 5)) {
      bullets.push(`فرصة [${op.isSample ? 'تجريبية' : 'مسجلة'}]: ${op.description} (ثقة ${op.confidence}%)`);
    }
  } else {
    bullets.push('لا توجد فرص مسجلة لهذه المؤسسة بعد.');
  }
  bullets.push(
    `درجة الملاءمة (استنتاج آلي): ${score}/100 — ${reasons.map((r) => `${r.reason} (${r.weight >= 0 ? '+' : ''}${r.weight})`).join('، ')}`,
  );

  return {
    agent: 'analysis',
    summary: `ملف ${org.name} جاهز. الدرجة محسوبة بقواعد شفافة وحُفظت في lead_scores.`,
    bullets,
    sources: [orgSource(org), { label: 'الدرجة', detail: 'استنتاج من قواعد شفافة (heuristic-v1)، وليس حقيقة' }],
  };
}

function buildDraft(orgName: string): string {
  return [
    `مرحبًا ${orgName}،`,
    'معكم فريق مدار — منصة إدارة المدارس.',
    'نسعد بتعريفكم كيف تساعد منصة مدار على تنظيم شؤون الطلاب والمعلمين والرسوم والتواصل مع أولياء الأمور.',
    'هل يناسبكم اتصال قصير هذا الأسبوع للتعريف بالمنصة؟',
    'شكرًا لكم.',
  ].join('\n');
}

async function salesAgent(ctx: BrainContext, slots: Slots): Promise<AgentOutput> {
  const org = await pickOrg(ctx, slots);
  if (!org) {
    return {
      agent: 'sales',
      summary: 'لم أجد المؤسسة المطلوبة لإعداد المسودة. اكتب اسم المؤسسة (مثال: «اكتب رسالة لمدرسة النور»).',
      bullets: ['لم يُنشأ أي طلب إرسال.', 'الإرسال لا يحدث أبدًا دون موافقة صريحة.'],
      sources: [DB_SOURCE],
    };
  }

  const draft = buildDraft(org.name);
  const approval = await requestApproval(ctx, {
    actionType: 'outreach.send',
    payload: {
      orgId: org.id,
      orgName: org.name,
      channel: 'whatsapp',
      draft,
      note: 'مسودة أُنشئت بواسطة وكيل المبيعات — تتطلب موافقة بشرية قبل أي إرسال.',
    },
    requestedByAgent: 'sales',
  });

  return {
    agent: 'sales',
    summary: `أُنشئت مسودة تواصل لـ ${org.name} وطُلب لها سجل موافقة (${approval.id}). لم يُرسل شيء.`,
    bullets: [
      'المسودة:',
      draft,
      `سجل الموافقة: ${approval.id} — الحالة: pending (بانتظار قرارك).`,
    ],
    sources: [orgSource(org), { label: 'سجل الموافقات', detail: 'جدول approvals' }],
  };
}

async function biAgent(ctx: BrainContext): Promise<AgentOutput> {
  const stats = await getStatsOverview(ctx);
  const sourceList = await listSources(ctx);
  const bullets: string[] = [];
  bullets.push(
    `المؤسسات: الإجمالي ${stats.totalOrgs} (حقيقية: ${stats.realOrgs}، تجريبية: ${stats.sampleOrgs}).`,
  );
  const typeEntries = Object.entries(stats.byType);
  if (typeEntries.length > 0) {
    bullets.push(
      `حسب النوع: ${typeEntries
        .map(([k, v]) => `${ORG_TYPE_LABELS[k as keyof typeof ORG_TYPE_LABELS] ?? k}: ${v}`)
        .join('، ')}.`,
    );
  }
  const stageEntries = Object.entries(stats.stages);
  bullets.push(
    stageEntries.length > 0
      ? `خط المبيعات: ${stageEntries.map(([k, v]) => `${k}: ${v}`).join('، ')}.`
      : 'خط المبيعات: لا توجد عملاء مسجلون بعد.',
  );
  bullets.push(`الفرص: ${stats.opportunities}، الأدلة: ${stats.assertions}، المصادر المسجلة: ${stats.sources}.`);
  bullets.push(`طلبات الموافقة المعلقة: ${stats.pendingApprovals}.`);
  if (stats.sources === 0) bullets.push('لم تُسجَّل مصادر بيانات بعد؛ محركات الجمع تُضاف في المرحلة الرابعة.');

  return {
    agent: 'bi',
    summary:
      stats.totalOrgs === 0
        ? 'مساحة العمل فارغة من المؤسسات حاليًا. الأرقام أعلاه تعكس الواقع ولا تتضمن بيانات مفترضة.'
        : 'ملخص حالة البيانات الحالية.',
    bullets,
    sources: [
      { label: 'قاعدة بيانات Madar Intelligence', detail: 'جداول organizations و leads و opportunities و approvals' },
    ],
  };
}

/** يشغّل وكيلًا واحدًا ويعيد نتيجته. */
export async function runAgent(agent: AgentKey, ctx: BrainContext, slots: Slots): Promise<AgentOutput> {
  switch (agent) {
    case 'discovery':
      return discoveryAgent(ctx, slots);
    case 'verification':
      return verificationAgent(ctx, slots);
    case 'analysis':
      return analysisAgent(ctx, slots);
    case 'sales':
      return salesAgent(ctx, slots);
    case 'bi':
      return biAgent(ctx);
    default: {
      const never: never = agent;
      throw new Error(`UNKNOWN_AGENT: ${String(never)}`);
    }
  }
}

export function agentLabel(agent: AgentKey): string {
  return AGENT_LABELS[agent];
}

export { BRAIN_MODEL };
