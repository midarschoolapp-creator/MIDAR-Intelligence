/**
 * صياغة استعلامات البحث ومطابقة الصلة بين النتيجة والمؤسسة.
 * الهدف: عدم الخلط بين مؤسسات متشابهة الأسماء.
 */

export function normalizeArabicLoose(text: string): string {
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

const NAME_STOPWORDS = new Set(
  [
    'مدرسة',
    'مدارس',
    'الأهلية',
    'الأهلي',
    'الخاصة',
    'الخاص',
    'الدولية',
    'الدولي',
    'النموذجية',
    'النموذجي',
    'الثانوية',
    'الثانوي',
    'الابتدائية',
    'الابتدائي',
    'الأساسية',
    'الأساسي',
    'للتعليم',
    'التعليم',
    'اليمن',
    'اليمنية',
    'أكاديمية',
    'جامعة',
    'كلية',
    'معهد',
    'في',
    'من',
    'على',
    'و',
    'بنين',
    'بنات',
    'العلمية',
    'العلمي',
    'الحديثة',
    'الحديث',
  ].map((w) => normalizeArabicLoose(w)),
);

/** كلمات الاسم المعنوية (بدون «مدرسة» ونحوها) لمطابقة نتائج البحث. */
export function significantNameTokens(name: string): string[] {
  const norm = normalizeArabicLoose(name);
  const all = norm.split(' ').filter((t) => t.length >= 3);
  const meaningful = all.filter((t) => !NAME_STOPWORDS.has(t));
  return meaningful.length > 0 ? meaningful : all;
}

function safeDecode(url: string): string {
  try {
    return decodeURIComponent(url);
  } catch {
    return url;
  }
}

/**
 * هل نتيجة البحث تخص هذه المؤسسة حقًا؟
 * يجب أن تظهر كل كلمات الاسم المعنوية، ثم يلزم دليل إضافي يمنع الخلط بين المدارس المتشابهة:
 * الاسم الكامل بالترتيب، أو ذكر المحافظة/المديرية في العنوان أو المقتطف أو الرابط.
 */
export function isRelevantSearchResult(
  name: string,
  result: { url: string; title: string; snippet: string },
  location?: { governorate?: string | null; district?: string | null },
): boolean {
  const tokens = significantNameTokens(name);
  if (tokens.length === 0) return true;
  const haystack = normalizeArabicLoose(`${result.title} ${result.snippet} ${safeDecode(result.url)}`);
  if (!tokens.every((t) => haystack.includes(t))) return false;
  const fullName = normalizeArabicLoose(name);
  if (fullName && haystack.includes(fullName)) return true;
  for (const place of [location?.governorate, location?.district]) {
    const p = place ? normalizeArabicLoose(place) : '';
    if (p.length >= 3 && haystack.includes(p)) return true;
  }
  return false;
}

/** صيغ كتابة الاسم المختلفة (بدون «مدرسة/أكاديمية»، وبدون أقواس). */
export function nameVariants(name: string): string[] {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  const variants = new Set<string>();
  if (trimmed) variants.add(trimmed);
  const stripped = trimmed.replace(/^(?:مدرسة|مدارس|أكاديمية|اكاديمية|جامعة|كلية|معهد|روضة|حضانة|ثانوية)\s+/u, '').trim();
  if (stripped.length >= 3 && stripped !== trimmed) variants.add(stripped);
  const noParen = trimmed.replace(/[（(][^)）]*[)）]/g, '').replace(/\s+/g, ' ').trim();
  if (noParen.length >= 3 && noParen !== trimmed) variants.add(noParen);
  if (stripped) {
    const strippedNoParen = stripped.replace(/[（(][^)）]*[)）]/g, '').replace(/\s+/g, ' ').trim();
    if (strippedNoParen.length >= 3) variants.add(strippedNoParen);
  }
  return Array.from(variants);
}

/** استعلامات المرحلة الرابعة والسادسة: الاسم + الموقع + عبارات التواصل وال قبول. */
export function buildSearchQueries(
  org: { name: string; governorate?: string | null; district?: string | null },
  max = 8,
): string[] {
  const variants = nameVariants(org.name);
  const primary = variants[0] ?? org.name.trim();
  const loc = [org.governorate, org.district].filter(Boolean).join(' ').trim();
  const queries: string[] = [];
  const push = (q: string) => {
    const clean = q.replace(/\s+/g, ' ').trim();
    if (clean && !queries.includes(clean)) queries.push(clean);
  };
  push(`${primary} ${loc}`);
  push(`${primary} واتساب`);
  push(`${primary} القبول والتسجيل`);
  push(`${primary} رقم الهاتف للتواصل والاستفسار`);
  push(`${primary} اتصل بنا`);
  push(`${primary} إدارة المدرسة`);
  for (const variant of variants.slice(1)) {
    push(`${variant} ${loc}`);
    push(`${variant} واتساب`);
    push(`${variant} القبول والتسجيل`);
  }
  return queries.slice(0, Math.max(1, max));
}
