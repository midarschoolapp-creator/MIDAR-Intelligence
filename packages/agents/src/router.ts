/**
 * توجيه الأوامر العربية — محلل محلي بقواعد ثابتة (بدون نموذج لغوي مدفوع).
 * يفهم الأمر، يستخرج المعطيات (محافظة، نوع مؤسسة، كلمة بحث)، ويختار الوكلاء.
 * لا يوجد SQL حر هنا؛ التوجيه نصي فقط، والتنفيذ عبر أدوات محددة مسبقًا.
 */

import type { AgentKey, Intent, OrgTypeDb } from './types';

export interface Slots {
  governorate?: string;
  orgType?: OrgTypeDb;
  keyword?: string;
}

export interface RouteResult {
  intent: Intent;
  agents: AgentKey[];
  slots: Slots;
}

/** تطبيع عربي مبسط: إزالة التشكيل وتوحيد الهمزات والألف والياء والتاء المربوطة. */
export function normalizeArabic(text: string): string {
  return text
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/[^\u0621-\u064Aa-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** بالاسم الموحّد كما هو مخزّن في قاعدة البيانات (مطابق لـ YEMEN_GOVERNORATES في @madar/sources). */
const GOVERNORATES = [
  'أمانة العاصمة', 'صنعاء', 'عدن', 'تعز', 'الحديدة', 'حضرموت', 'إب', 'حجة', 'ذمار', 'لحج', 'أبين',
  'شبوة', 'المهرة', 'مأرب', 'الجوف', 'عمران', 'الضالع', 'البيضاء', 'صعدة', 'سقطرى', 'ريمة', 'المحويت',
];

/**
 * نمط يطابق الكلمة مستقلةً، مع السماح بالحروف الملتصقة قبلها (و، ف، ب، ل، ك، لل).
 * يمنع مطابقة «اب» داخل «ابحث» أو «كم» داخل «عليكم».
 */
function wholeWord(word: string): RegExp {
  const norm = normalizeArabic(word);
  const forms = norm.startsWith('ال') ? `(?:[بلك]?${norm}|لل${norm.slice(2)})` : `[بلك]?${norm}`;
  return new RegExp(`(?<=^|\\s)[وف]?${forms}(?=\\s|$)`);
}

const GOVERNORATE_PATTERNS = GOVERNORATES.map((name) => ({ name, pattern: wholeWord(name) }));

/** الكلمات القصيرة جدًا تُطابق مستقلةً فقط؛ الأطول تُطابق داخل الكلمة لتشمل تصريفاتها. */
function mentions(normalizedText: string, word: string): boolean {
  const norm = normalizeArabic(word);
  return norm.length <= 2 ? wholeWord(norm).test(normalizedText) : normalizedText.includes(norm);
}

const ORG_TYPE_SYNONYMS: Array<{ type: OrgTypeDb; words: string[] }> = [
  { type: 'school', words: ['مدارس', 'مدرسه', 'مدرسة'] },
  { type: 'university', words: ['جامعات', 'جامعه'] },
  { type: 'institute', words: ['معاهد', 'معهد'] },
  { type: 'training_center', words: ['مراكز تدريب', 'مركز تدريب'] },
  { type: 'language_center', words: ['مراكز لغه', 'مركز لغه'] },
  { type: 'quran_center', words: ['تحفيظ', 'قران', 'قرانيه'] },
  { type: 'nursery', words: ['حضانات', 'حضانه', 'روضات', 'روضه'] },
  { type: 'academy', words: ['اكاديميات', 'اكاديميه'] },
];

const KEYWORDS: Record<Intent, string[]> = {
  draft: ['اكتب', 'رساله', 'مسوده', 'تواصل', 'متابعه', 'عرض سعر', 'واتساب', 'بريد', 'اتصل', 'مراسله'],
  verify: ['تحقق', 'التحقق', 'تدقيق', 'دقق', 'مكرر', 'مكرره', 'تكرار', 'دمج', 'مراجعه', 'تعارض', 'ثقه'],
  analyze: ['حلل', 'تحليل', 'قيم', 'تقييم', 'ملف', 'منافس', 'منافسين', 'فرصه', 'فرص', 'احتياج', 'احتياجات', 'ملاءمه'],
  report: ['تقرير', 'ملخص', 'كم', 'احصائيات', 'احصاء', 'احصاييات', 'اداء', 'مؤشرات', 'مؤشر', 'عدد', 'وضع'],
  discover: ['اكتشف', 'استكشف', 'ابحث', 'بحث', 'وجد', 'قائمه', 'اعرض', 'اظهر', 'مؤسسات', 'المؤسسات', 'مدارس', 'المدارس', 'جامعات', 'معاهد'],
  help: ['مساعده', 'ماذا', 'كيف', 'مرحبا', 'اهلا', 'السلام', 'من انت', 'وش', 'ايش', 'شغل'],
};

const STOPWORDS = new Set([
  'في', 'من', 'عن', 'علي', 'الي', 'و', 'او', 'يا', 'ما', 'كم', 'هل', 'مع', 'لدي', 'التي', 'الذي', 'كل', 'هذا', 'هذه',
  'عندي', 'اريد', 'ابغي', 'عايز', 'افعل', 'اعمل', 'لي', 'لنا', 'هم', 'ان', 'الى', 'حول', 'بشان', 'لدينا',
  'اكتب', 'رساله', 'مسوده', 'تواصل', 'متابعه', 'عرض', 'بريد', 'التحقق', 'تحقق', 'تدقيق', 'دقق', 'تكرار', 'دمج', 'مراجعه',
  'تعارض', 'ثقه', 'حلل', 'تحليل', 'قيم', 'تقييم', 'ملف', 'منافس', 'منافسين', 'فرصه', 'فرص', 'احتياج', 'احتياجات', 'ملاءمه',
  'تقرير', 'ملخص', 'احصائيات', 'احصاء', 'اداء', 'مؤشرات', 'مؤشر', 'عدد', 'اكتشف', 'استكشف', 'ابحث', 'بحث', 'قائمه', 'اعرض',
  'اظهر', 'مؤسسات', 'مؤسسه', 'المؤسسات', 'مدارس', 'المدارس', 'مدرسه', 'مدرسه', 'جامعات', 'جامعه', 'معاهد', 'معهد', 'البيانات',
  'بيانات', 'مساعده', 'ماذا', 'كيف', 'مرحبا', 'اهلا', 'السلام', 'عليكم', 'من', 'انت', 'شغل', 'وضع', 'لـ', 'عن', 'مكرر', 'مكرره',
  'لغه', 'تدريب', 'مركز', 'مراكز', 'تحفيظ', 'قران', 'اكاديميه', 'حضانه', 'روضه', 'جيد', 'جيده', 'ممتاز', 'واعد', 'محتمل', 'محتملين',
  'عملاء', 'عميل', 'كل', 'جميع', 'معلومات', 'معلومه', 'بيانات', 'لديك', 'لديكم', 'المنصه', 'هنا', 'الان', 'الذي', 'اللي', 'عنه',
  'واتساب', 'الواتساب', 'عبر',
]);

const NORMALIZED_STOPWORDS = new Set(Array.from(STOPWORDS).map((w) => normalizeArabic(w)));

/** استخراج الكلمات المعنوية المتبقية للبحث عن اسم مؤسسة. */
function extractKeyword(normalized: string): string | undefined {
  const tokens = normalized
    .split(' ')
    .map((t) => {
      let s = t;
      if (s.length > 3 && /^[وفلبك]/.test(s) && !NORMALIZED_STOPWORDS.has(s)) s = s.slice(1);
      return s;
    })
    .filter((t) => t.length >= 3 && !NORMALIZED_STOPWORDS.has(t));
  if (tokens.length === 0) return undefined;
  return tokens.sort((a, b) => b.length - a.length)[0];
}

/** يحوّل أمرًا عربيًا إلى نية ووكلاء ومعطيات. */
export function routeCommand(text: string): RouteResult {
  const norm = normalizeArabic(text);

  let governorate: string | undefined;
  let withoutGovernorate = norm;
  for (const { name, pattern } of GOVERNORATE_PATTERNS) {
    if (pattern.test(norm)) {
      governorate = name;
      withoutGovernorate = norm.replace(pattern, ' ');
      break;
    }
  }

  let orgType: OrgTypeDb | undefined;
  for (const entry of ORG_TYPE_SYNONYMS) {
    if (entry.words.some((w) => norm.includes(normalizeArabic(w)))) {
      orgType = entry.type;
      break;
    }
  }

  const has = (list: string[]) => list.some((w) => mentions(norm, w));

  // ترتيب الأولوية: المسودة (إجراء خارجي محتمل) ثم التحقق ثم التحليل ثم التقرير ثم الاكتشاف.
  const agents: AgentKey[] = [];
  let intent: Intent = 'help';

  if (has(KEYWORDS.draft) && has(['اكتب', 'رساله', 'مسوده', 'تواصل', 'متابعه', 'عرض سعر', 'واتساب'])) {
    intent = 'draft';
    agents.push('sales');
  }
  if (has(KEYWORDS.verify)) {
    if (intent === 'help') intent = 'verify';
    agents.push('verification');
  }
  if (has(KEYWORDS.analyze)) {
    if (intent === 'help') intent = 'analyze';
    agents.push('analysis');
  }
  if (has(KEYWORDS.report)) {
    if (intent === 'help') intent = 'report';
    agents.push('bi');
  }
  if (has(KEYWORDS.discover)) {
    if (intent === 'help') intent = 'discover';
    if (!agents.includes('discovery') && intent === 'discover') agents.push('discovery');
    else if (!agents.includes('discovery')) agents.push('discovery');
  }

  // وجّه الاكتشاف فقط إذا كان الأمر طلب بيانات/بحث، وليس مجرد ذكر كلمة «مدارس».
  if (intent === 'help') {
    return { intent: 'help', agents: [], slots: { governorate, orgType } };
  }

  // حذف التكرار مع الحفاظ على الترتيب.
  const uniqueAgents = Array.from(new Set(agents));

  // المحافظة شرط مستقل، فلا تُستخدم أيضًا كاسم مؤسسة. الاستثناء: «حلل جامعة صنعاء» حيث لا اسم سواها.
  let keyword: string | undefined;
  if (intent === 'discover' || intent === 'verify') {
    keyword = extractKeyword(withoutGovernorate);
  } else if (intent === 'analyze' || intent === 'draft') {
    keyword = extractKeyword(withoutGovernorate) ?? extractKeyword(norm);
  }

  return {
    intent,
    agents: uniqueAgents,
    slots: { governorate, orgType, keyword },
  };
}
