/**
 * الوكلاء المتخصصون — تنفيذ المرحلة الثالثة.
 * كل وكيل يستخدم أدوات محددة مسبقًا فقط، ويعيد إجابة منظمة مع مصادرها.
 * الاستنتاجات تُوسم دائمًا كاستنتاج، والإجراء الخارجي يبقى طلب موافقة فقط.
 */

import type { BrainContext, AgentKey, AgentOutput, SourceRef } from './types';
import { AGENT_LABELS, BRAIN_MODEL, ORG_TYPE_LABELS } from './types';
import type { Slots } from './router';
import {
  createOpportunity,
  findDuplicates,
  getOrgProfile,
  getReviewQueue,
  getStatsOverview,
  listCompetitors,
  listFollowUps,
  listLeads,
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
      summary: 'لا توجد مؤسسات مطابقة في قاعدة البيانات حاليًا. شغّل محركات الجمع من صفحة «مصادر البيانات» لجمع مؤسسات حقيقية.',
      bullets: [
        slots.governorate ? `المحافظة المطلوبة: ${slots.governorate}` : 'لم تُحدَّد محافظة.',
        slots.orgType ? `النوع: ${ORG_TYPE_LABELS[slots.orgType]}` : 'لم يُحدَّد نوع المؤسسة.',
        'لا تُعرض أي بيانات غير موجودة، ولا يُدّعى وجود تغطية لمصدر غير موصول.',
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
  if (stats.sources === 0) bullets.push('لم تُسجَّل مصادر بيانات بعد؛ شغّل محركات الجمع من صفحة «مصادر البيانات».');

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

async function competitorAgent(ctx: BrainContext, slots: Slots): Promise<AgentOutput> {
  const competitors = await listCompetitors(ctx);
  if (competitors.length === 0) {
    return {
      agent: 'competitor',
      summary: 'لا توجد بيانات منافسين مسجلة بعد. أضف منافسين من صفحة «المنافسون» أو استورد ملفًا.',
      bullets: [
        'لا يُختلق أي منافس أو سعر.',
        'الأسعار المنشورة فقط (published prices) تُسجَّل مع مصدرها.',
      ],
      sources: [DB_SOURCE],
    };
  }

  const bullets: string[] = [];
  for (const c of competitors.slice(0, 15)) {
    const productSummary =
      c.products.length > 0
        ? c.products.map((p) => `${p.name}${p.priceText ? ` (${p.priceText}${p.currency ? ' ' + p.currency : ''})` : ''}`).join('، ')
        : 'لا توجد منتجات/أسعار مسجلة.';
    bullets.push(`${c.name}${c.website ? ` — ${c.website}` : ''}: ${productSummary}`);
  }
  if (competitors.length > 15) bullets.push(`... و ${competitors.length - 15} منافس إضافي.`);

  return {
    agent: 'competitor',
    summary: `تم العثور على ${competitors.length} منافس (استنتاج تحليلي، وليس حقيقة عن السوق).`,
    bullets,
    sources: [{ label: 'قاعدة بيانات Madar Intelligence', detail: 'جداول competitors و competitor_products' }],
  };
}

async function needsAgent(ctx: BrainContext, slots: Slots): Promise<AgentOutput> {
  const org = await pickOrg(ctx, slots);
  if (!org) {
    // إذا لم يُحدد اسم مؤسسة، نحلل جميع المؤسسات (أول 10) وأنشئ فرصًا.
    const rows = await searchOrgs(ctx, { governorate: slots.governorate, orgType: slots.orgType, limit: 10 });
    if (rows.length === 0) {
      return {
        agent: 'needs',
        summary: 'لا توجد مؤسسات لتحليل احتياجاتها. اجمع مؤسسات من صفحة «مصادر البيانات» أولًا.',
        bullets: ['الاحتياجات تُستنتج من البيانات (استنتاج)، ولا تُعرض كحقائق.'],
        sources: [DB_SOURCE],
      };
    }
    let created = 0;
    const bullets: string[] = [];
    for (const o of rows) {
      const opp = await createOpportunity(ctx, {
        orgId: o.id,
        type: 'fee_management',
        description: `فرصة محتملة: ${o.name} قد تحتاج نظامًا لإدارة الرسوم والحضور (استنتاج آلي، ثقة 40%).`,
        confidence: 40,
        isSample: o.isSample,
      });
      if (opp) created++;
      bullets.push(`${o.name}: فرصة «إدارة رسوم/حضور» (ثقة 40%)${o.isSample ? ' [تجريبية]' : ''}`);
    }
    return {
      agent: 'needs',
      summary: `تم تحليل ${rows.length} مؤسسة وإنشاء ${created} فرصة (استنتاج آلي، ثقة منخفضة — تحتاج مراجعة بشرية).`,
      bullets,
      sources: [{ label: 'قاعدة بيانات Madar Intelligence', detail: 'جداول organizations و opportunities' }],
    };
  }

  const profile = await getOrgProfile(ctx, { orgId: org.id });
  if (!profile) {
    return {
      agent: 'needs',
      summary: 'تعذر قراءة ملف المؤسسة.',
      bullets: [],
      sources: [DB_SOURCE],
    };
  }

  const needs: Array<{ type: string; description: string; confidence: number }> = [];
  if (!profile.org.website) needs.push({ type: 'digital_presence', description: 'لا يوجد موقع إلكتروني — فرصة لتقديم منصة رقمية.', confidence: 50 });
  if (profile.contacts.length === 0) needs.push({ type: 'contact_channels', description: 'لا توجد قنوات تواصل منشورة — فرصة لتوسيع التواجد.', confidence: 45 });
  if (profile.assertions.length < 3) needs.push({ type: 'data_quality', description: 'بيانات غير مكتملة — فرصة لتقديم خدمة جمع/تنظيم البيانات.', confidence: 40 });
  if (needs.length === 0) needs.push({ type: 'general', description: 'البيانات مكتملة نسبيًا — فرصة لتقديم منصة إدارة مدرسية.', confidence: 55 });

  let created = 0;
  for (const n of needs) {
    const opp = await createOpportunity(ctx, {
      orgId: org.id,
      type: n.type,
      description: `${n.description} (استنتاج آلي، ثقة ${n.confidence}%)`,
      confidence: n.confidence,
      isSample: org.isSample,
    });
    if (opp) created++;
  }

  const bullets: string[] = needs.map((n) => `${n.type}: ${n.description} (ثقة ${n.confidence}%)`);
  bullets.push(`أُنشئت ${created} فرصة في جدول opportunities (استنتاج، needs_review).`);

  return {
    agent: 'needs',
    summary: `تم تحليل احتياجات ${org.name} وإنشاء ${created} فرصة (استنتاج آلي).`,
    bullets,
    sources: [orgSource(org), { label: 'الفرص', detail: 'استنتاج من قواعد شفافة (heuristic-v1)، وليس حقيقة' }],
  };
}

async function followupAgent(ctx: BrainContext, slots: Slots): Promise<AgentOutput> {
  const followUps = await listFollowUps(ctx);
  const allLeads = await listLeads(ctx, { limit: 20 });

  if (allLeads.length === 0) {
    return {
      agent: 'followup',
      summary: 'لا توجد عملاء محتملون (leads) مسجلون بعد. أضف leads من صفحة «العملاء المحتملون».',
      bullets: ['لا تُختلق بيانات.'],
      sources: [DB_SOURCE],
    };
  }

  const bullets: string[] = [];
  const stageCounts: Record<string, number> = {};
  for (const l of allLeads) {
    stageCounts[l.stage] = (stageCounts[l.stage] ?? 0) + 1;
  }
  const stageSummary = Object.entries(stageCounts)
    .map(([k, v]) => `${k}: ${v}`)
    .join('، ');
  bullets.push(`خط المبيعات: ${stageSummary}.`);

  if (followUps.length > 0) {
    bullets.push(`متابعات قادمة (خلال 7 أيام): ${followUps.length}`);
    for (const f of followUps.slice(0, 10)) {
      const date = f.nextFollowUpAt ? new Date(f.nextFollowUpAt).toISOString().slice(0, 10) : '—';
      bullets.push(`• ${f.orgName} — مرحلة ${f.stage} — متابعة ${date}`);
    }
  } else {
    bullets.push('لا توجد متابعات مجدولة خلال 7 أيام.');
  }

  return {
    agent: 'followup',
    summary: `تم عرض ${allLeads.length} عميل محتمل و ${followUps.length} متابعة قادمة.`,
    bullets,
    sources: [{ label: 'قاعدة بيانات Madar Intelligence', detail: 'جدول leads' }],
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
    case 'competitor':
      return competitorAgent(ctx, slots);
    case 'needs':
      return needsAgent(ctx, slots);
    case 'sales':
      return salesAgent(ctx, slots);
    case 'followup':
      return followupAgent(ctx, slots);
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
