/**
 * محرك درجة الملاءمة والاحتياجات المحتملة (المرحلة 5) — قواعد معلنة وقابلة للتفسير.
 *
 * مبادئ:
 * - الدرجة استنتاج آلي (madar-fit-v1) من قواعد ثابتة، وليست حكمًا على جودة المؤسسة.
 * - كل سبب يحمل وزنه ودليله ونوعه (حقيقة من قاعدة البيانات أم استنتاج).
 * - مجموع أوزان الأسباب يساوي الدرجة النهائية دائمًا (بعد حدّي 0 و100).
 * - الاحتياجات المحتملة استنتاجات دائمًا (kind: 'inference') بثقة متوسطة أو أقل، ولا تُعرض كحقائق.
 */

import type { OrgTypeDb } from './types';
import { ORG_TYPE_LABELS } from './types';

export const FIT_MODEL = 'madar-fit-v1';

export interface FitReason {
  code: string;
  reason: string;
  weight: number;
  evidence: string;
  kind: 'fact' | 'inference';
}

export interface FitResult {
  score: number;
  band: 'high' | 'medium' | 'low';
  bandLabel: string;
  model: string;
  disclaimer: string;
  reasons: FitReason[];
}

export interface FitOrgInput {
  name: string;
  type: OrgTypeDb;
  website: string | null;
  description: string | null;
  isSample: boolean;
  governorate: string | null;
  district: string | null;
  contacts: Array<{ channel: string; value: string }>;
  /** حقائق (kind=fact) فقط؛ الاستنتاجات لا تدخل في الدرجة. */
  factAssertions: Array<{ field: string; status: string }>;
}

export interface InferredNeed {
  code: string;
  title: string;
  rationale: string;
  confidence: number;
  kind: 'inference';
  basedOn: string[];
}

const TYPE_FIT: Partial<Record<OrgTypeDb, { weight: number; reason: string }>> = {
  school: { weight: 15, reason: 'نوع المؤسسة (مدرسة) مناسب مباشرة لمنتج إدارة المدارس' },
  nursery: { weight: 15, reason: 'نوع المؤسسة (روضة/حضانة) مناسب مباشرة لمنتج إدارة المدارس' },
  academy: { weight: 15, reason: 'نوع المؤسسة (أكاديمية) مناسب مباشرة لمنتج إدارة المدارس' },
  institute: { weight: 8, reason: 'نوع المؤسسة (معهد) مناسب جزئيًا لمنتج إدارة المؤسسات التعليمية' },
  training_center: { weight: 8, reason: 'نوع المؤسسة (مركز تدريب) مناسب جزئيًا لمنتج إدارة المؤسسات التعليمية' },
  language_center: { weight: 8, reason: 'نوع المؤسسة (مركز لغة) مناسب جزئيًا لمنتج إدارة المؤسسات التعليمية' },
  quran_center: { weight: 8, reason: 'نوع المؤسسة (مركز تحفيظ) مناسب جزئيًا لمنتج إدارة المؤسسات التعليمية' },
  university: { weight: 5, reason: 'نوع المؤسسة (جامعة) قد يحتاج منتجًا مختلفًا أو تكاملًا خاصًا' },
};

function clampReasons(reasons: FitReason[], raw: number, score: number): FitReason[] {
  const result = [...reasons];
  if (raw > score) {
    result.push({
      code: 'clamp_high',
      reason: 'الحد الأعلى للدرجة',
      weight: score - raw,
      evidence: `المجموع الخام ${raw} يُحدّ عند 100`,
      kind: 'inference',
    });
  } else if (raw < score) {
    result.push({
      code: 'clamp_low',
      reason: 'الحد الأدنى للدرجة',
      weight: score - raw,
      evidence: `المجموع الخام ${raw} يُرفع إلى 0`,
      kind: 'inference',
    });
  }
  return result;
}

/** حساب درجة الملاءمة مع أسباب مفسَّرة. مجموع الأوزان = الدرجة. */
export function computeFit(input: FitOrgInput): FitResult {
  const reasons: FitReason[] = [];
  let raw = 0;
  const add = (r: FitReason) => {
    reasons.push(r);
    raw += r.weight;
  };

  // 1) الموقع الجغرافي
  if (input.governorate) {
    add({
      code: 'location',
      reason: 'الموقع الجغرافي محدد',
      weight: 15,
      evidence: `المحافظة: ${input.governorate}${input.district ? ` — المديرية: ${input.district}` : ''}`,
      kind: 'fact',
    });
  } else {
    add({
      code: 'location_missing',
      reason: 'الموقع الجغرافي غير محدد',
      weight: -5,
      evidence: 'لا يوجد سجل موقع مرتبط بالمؤسسة في قاعدة البيانات',
      kind: 'fact',
    });
  }

  // 2) قنوات التواصل والموقع الإلكتروني
  const hasPhone = input.contacts.some((c) => c.channel === 'phone');
  const hasEmail = input.contacts.some((c) => c.channel === 'email');
  const website = input.website ?? input.contacts.find((c) => c.channel === 'website')?.value ?? null;
  if (hasPhone) {
    add({
      code: 'phone',
      reason: 'هاتف منشور متاح للتواصل',
      weight: 10,
      evidence: `قناة هاتف مسجلة من مصدر منشور`,
      kind: 'fact',
    });
  }
  if (hasEmail) {
    add({
      code: 'email',
      reason: 'بريد إلكتروني منشور متاح للتواصل',
      weight: 10,
      evidence: 'قناة بريد إلكتروني مسجلة من مصدر منشور',
      kind: 'fact',
    });
  }
  if (website) {
    add({
      code: 'website',
      reason: 'الموقع الإلكتروني متاح',
      weight: 10,
      evidence: `الموقع: ${website}`,
      kind: 'fact',
    });
  }
  if (!hasPhone && !hasEmail && !website) {
    add({
      code: 'no_contact',
      reason: 'لا توجد قناة تواصل منشورة',
      weight: -10,
      evidence: 'لم يُسجَّل هاتف أو بريد أو موقع من أي مصدر',
      kind: 'fact',
    });
  }

  // 3) ملاءمة النوع (استنتاج من النوع، وليس حكمًا على المؤسسة)
  const typeFit = TYPE_FIT[input.type];
  if (typeFit) {
    add({
      code: 'type_fit',
      reason: typeFit.reason,
      weight: typeFit.weight,
      evidence: `النوع المسجل: ${ORG_TYPE_LABELS[input.type]}`,
      kind: 'inference',
    });
  }

  // 4) جودة البيانات المتاحة
  const factCount = input.factAssertions.length;
  const verifiedCount = input.factAssertions.filter((a) => a.status === 'verified').length;
  const conflictCount = input.factAssertions.filter((a) => a.status === 'conflict').length;
  if (factCount === 0) {
    add({
      code: 'no_facts',
      reason: 'لا توجد بيانات كافية عن المؤسسة',
      weight: -5,
      evidence: 'لا توجد أدلة مسجلة (assertions) لهذه المؤسسة',
      kind: 'fact',
    });
  } else if (verifiedCount > 0) {
    const weight = Math.min(15, verifiedCount * 5);
    add({
      code: 'verified_data',
      reason: 'بيانات موثّقة من مصدرين مستقلين',
      weight,
      evidence: `${verifiedCount} حقلًا موثّقًا من أصل ${factCount}`,
      kind: 'fact',
    });
  } else {
    add({
      code: 'single_source',
      reason: 'البيانات مسجلة من مصدر واحد وغير موثّقة بمصدر ثانٍ',
      weight: 3,
      evidence: `${factCount} حقلًا مسجلًا بلا توثيق مزدوج`,
      kind: 'fact',
    });
  }
  if (conflictCount > 0) {
    add({
      code: 'conflicts',
      reason: 'توجد تعارضات في البيانات تحتاج مراجعة',
      weight: -10,
      evidence: `${conflictCount} حقلًا متعارضًا`,
      kind: 'fact',
    });
  }

  // ملاحظة: لا تدخل الفرص أو الاستنتاجات في الدرجة، حتى لا تعيد النتيجة تغذية نفسها.

  // 5) بيانات تجريبية: لا تُحسب كفرصة حقيقية
  if (input.isSample) {
    add({
      code: 'sample_data',
      reason: 'بيانات تجريبية وليست حقيقية',
      weight: -30,
      evidence: 'is_sample=true',
      kind: 'fact',
    });
  }

  const score = Math.max(0, Math.min(100, raw));
  const finalReasons = clampReasons(reasons, raw, score);
  const band: FitResult['band'] = score >= 70 ? 'high' : score >= 40 ? 'medium' : 'low';
  const bandLabel = band === 'high' ? 'ملاءمة عالية' : band === 'medium' ? 'ملاءمة متوسطة' : 'ملاءمة منخفضة';

  return {
    score,
    band,
    bandLabel,
    model: FIT_MODEL,
    disclaimer:
      'الدرجة استنتاج آلي من قواعد معلنة (madar-fit-v1) تعتمد على البيانات المتاحة في قاعدة البيانات فقط، وليست حكمًا على جودة المؤسسة.',
    reasons: finalReasons,
  };
}

/**
 * استنتاج احتياجات محتملة من نوع المؤسسة وبياناتها المتاحة.
 * كل النتائج استنتاجات (kind: 'inference') بثقة <= 75، وتُعرض للمستخدم كفرضيات تحتاج تحققًا بشريًا.
 */
export function inferNeeds(input: FitOrgInput): InferredNeed[] {
  const needs: InferredNeed[] = [];
  const hasPhone = input.contacts.some((c) => c.channel === 'phone');
  const hasEmail = input.contacts.some((c) => c.channel === 'email');
  const website = input.website ?? input.contacts.find((c) => c.channel === 'website')?.value ?? null;
  const verifiedCount = input.factAssertions.filter((a) => a.status === 'verified').length;
  const evidenceBoost = (hasPhone || hasEmail ? 5 : 0) + (verifiedCount >= 2 ? 5 : 0);
  const cap = (n: number) => Math.max(25, Math.min(75, n));

  const add = (code: string, title: string, rationale: string, base: number, basedOn: string[]) => {
    needs.push({
      code,
      title,
      rationale,
      confidence: cap(base + evidenceBoost),
      kind: 'inference',
      basedOn,
    });
  };

  switch (input.type) {
    case 'school':
    case 'nursery':
    case 'academy':
      add(
        'school_management',
        'نظام إدارة مدرسية (قبول، سجلات الطلاب، الدرجات، الرسوم)',
        'نوع المؤسسة (مدرسة/روضة/أكاديمية) يشير إلى حاجة محتملة لأدوات إدارة يومية.',
        60,
        ['نوع المؤسسة'],
      );
      add(
        'parent_communication',
        'تطبيق تواصل منظم مع أولياء الأمور',
        'المؤسسات المدرسية غالبًا تحتاج قناة منظمة للإعلانات والنتائج والتواصل مع الأهالي.',
        50,
        ['نوع المؤسسة'],
      );
      break;
    case 'institute':
    case 'training_center':
    case 'language_center':
    case 'quran_center':
      add(
        'course_management',
        'نظام إدارة التسجيل والدورات',
        'نوع المؤسسة (معهد/مركز تدريب أو تعليم) يشير إلى حاجة محتملة لإدارة التسجيل والدورات.',
        55,
        ['نوع المؤسسة'],
      );
      add(
        'online_registration',
        'تسجيل إلكتروني للطلاب',
        'مراكز التدريب واللغات غالبًا تستقبل تسجيلات متكررة وقد تستفيد من نموذج تسجيل إلكتروني.',
        50,
        ['نوع المؤسسة'],
      );
      break;
    case 'university':
      add(
        'academic_management',
        'أنظمة إدارة أكاديمية وقبول',
        'نوع المؤسسة (جامعة) قد يحتاج أنظمة أكاديمية أوسع من منتج إدارة المدارس.',
        45,
        ['نوع المؤسسة'],
      );
      add(
        'online_registration',
        'تسجيل إلكتروني للطلاب',
        'الجامعات غالبًا تحتاج قناة تسجيل وقبول منظمة.',
        45,
        ['نوع المؤسسة'],
      );
      break;
    default:
      add(
        'general_management',
        'أداة رقمية لإدارة المؤسسة',
        'نوع المؤسسة غير محدد بدقة؛ الحاجة المحتملة عامة وتحتاج تحققًا.',
        35,
        ['نوع المؤسسة غير محدد'],
      );
  }

  if (!website) {
    add(
      'website',
      'موقع إلكتروني أو صفحة تعريفية',
      'لا يوجد موقع إلكتروني مسجل في بياناتنا. غيابه عن بياناتنا لا يثبت عدم وجوده؛ الفرضية تحتاج تحققًا.',
      40,
      ['website غير مسجل في قاعدة البيانات'],
    );
  } else {
    add(
      'digital_presence',
      'تحسين الحضور الرقمي وقنوات التواصل',
      'الموقع الإلكتروني مسجل؛ قد تكون هناك فرصة لتحسين التواصل الرقمي، وهي فرضية منخفضة الثقة.',
      30,
      ['website مسجل'],
    );
  }

  if (!hasPhone && !hasEmail) {
    add(
      'contact_channels',
      'نشر قنوات تواصل رسمية',
      'لا توجد أرقام هاتف أو بريد إلكتروني منشورة في بياناتنا، ما يصعّب التواصل حتى مع وجود اهتمام.',
      45,
      ['لا توجد قناة هاتف أو بريد مسجلة'],
    );
  }

  // ترتيب: الأعلى ثقة أولًا.
  return needs.sort((a, b) => b.confidence - a.confidence);
}

/** أعلى الاحتياجات ثقة لتحويلها إلى فرص مقترحة (لا تُحوَّل الفرضيات الضعيفة جدًا). */
export function proposeOpportunities(needs: InferredNeed[]): InferredNeed[] {
  return needs.filter((n) => n.confidence >= 45).slice(0, 3);
}
