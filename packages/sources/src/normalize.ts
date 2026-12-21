/**
 * تطبيع البيانات: الأسماء العربية، أسماء المحافظات، أنواع المؤسسات، قنوات التواصل.
 * كل الدوال نقية وقابلة للاختبار.
 */

/** المحافظات اليمنية بالاسم العربي الموحّد المستخدم في قاعدة البيانات والواجهة. */
export const YEMEN_GOVERNORATES = [
  'أمانة العاصمة',
  'صنعاء',
  'عدن',
  'تعز',
  'الحديدة',
  'حضرموت',
  'إب',
  'ذمار',
  'حجة',
  'المحويت',
  'صعدة',
  'عمران',
  'البيضاء',
  'الضالع',
  'لحج',
  'أبين',
  'شبوة',
  'المهرة',
  'مأرب',
  'الجوف',
  'ريمة',
  'سقطرى',
] as const;

export type YemenGovernorate = (typeof YEMEN_GOVERNORATES)[number];

/** مرادفات الأسماء (عربية وإنجليزية كما ترد في المصادر) → الاسم الموحّد. */
const GOVERNORATE_ALIASES: Record<string, YemenGovernorate> = {
  'امانة العاصمة': 'أمانة العاصمة',
  'أمانة العاصمة': 'أمانة العاصمة',
  'صنعاء العاصمة': 'أمانة العاصمة',
  'امانات العاصمة': 'أمانة العاصمة',
  'sanaa city': 'أمانة العاصمة',
  "sana'a city": 'أمانة العاصمة',
  'sanaa': 'صنعاء',
  "sana'a": 'صنعاء',
  'sana’a': 'صنعاء',
  'محافظة صنعاء': 'صنعاء',
  صنعاء: 'صنعاء',
  عدن: 'عدن',
  aden: 'عدن',
  تعز: 'تعز',
  "ta'iz": 'تعز',
  taiz: 'تعز',
  تعزية: 'تعز',
  الحديدة: 'الحديدة',
  'al hodeidah': 'الحديدة',
  hodeidah: 'الحديدة',
  'al hudaydah': 'الحديدة',
  حضرموت: 'حضرموت',
  hadramawt: 'حضرموت',
  hadramout: 'حضرموت',
  المكلا: 'حضرموت',
  إب: 'إب',
  اب: 'إب',
  ibb: 'إب',
  ذمار: 'ذمار',
  dhamar: 'ذمار',
  حجة: 'حجة',
  hajjah: 'حجة',
  المحويت: 'المحويت',
  'al mahwit': 'المحويت',
  صعدة: 'صعدة',
  "sa'dah": 'صعدة',
  saada: 'صعدة',
  عمران: 'عمران',
  amran: 'عمران',
  البيضاء: 'البيضاء',
  'al bayda': 'البيضاء',
  الضالع: 'الضالع',
  "ad dali'": 'الضالع',
  الضالعي: 'الضالع',
  لحج: 'لحج',
  lahj: 'لحج',
  أبين: 'أبين',
  ابين: 'أبين',
  abyan: 'أبين',
  شبوة: 'شبوة',
  shabwah: 'شبوة',
  المهرة: 'المهرة',
  المهره: 'المهرة',
  'al maharah': 'المهرة',
  'al mahrah': 'المهرة',
  مأرب: 'مأرب',
  مارب: 'مأرب',
  "ma'rib": 'مأرب',
  marib: 'مأرب',
  الجوف: 'الجوف',
  'al jawf': 'الجوف',
  ريمة: 'ريمة',
  raymah: 'ريمة',
  سقطرى: 'سقطرى',
  socotra: 'سقطرى',
  سقطرة: 'سقطرى',
};

/** توحيد النص العربي: إزالة التشكيل والتطويل، توحيد الألف والهمزة والتاء المربوطة والياء. */
export function normalizeArabic(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .trim()
    .replace(/\s+/g, ' ');
}

/** تطبيع اسم المؤسسة للمقارنة وكشف التكرار: يوحّد الكتابة ويزيل بادئة «مدرسة» و«ال» فقط. */
export function normalizeName(input: string): string {
  const base = normalizeArabic(input)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const stripped = base
    .replace(/^(مدرسه|مدارس|مدرسة)\s+/u, '')
    .replace(/^ال(?=\S)/u, '')
    .replace(/\s+/g, ' ')
    .trim();
  const result = stripped.length > 0 ? stripped : base;
  return result.length > 0 ? result : normalizeArabic(input);
}

/** إرجاع الاسم الموحّد للمحافظة إن عُرف، وإلا null. */
export function canonicalGovernorate(input: string | undefined | null): YemenGovernorate | null {
  if (!input) return null;
  const raw = normalizeArabic(input);
  const direct = GOVERNORATE_ALIASES[raw] ?? GOVERNORATE_ALIASES[String(input).trim().toLowerCase()];
  if (direct) return direct;
  // مطابقة جزئية لأسماء مثل «محافظة عدن».
  for (const key of Object.keys(GOVERNORATE_ALIASES)) {
    if (raw.includes(normalizeArabic(key))) return GOVERNORATE_ALIASES[key];
  }
  return null;
}

/** تطبيع رقم الهاتف إلى صيغة موحّدة بسيطة (أرقام و+ فقط). */
export function normalizePhone(input: string): string {
  const cleaned = input.replace(/[^\d+]/g, '');
  if (cleaned.startsWith('00966')) return `+966${cleaned.slice(5)}`;
  if (cleaned.startsWith('00967')) return `+967${cleaned.slice(5)}`;
  return cleaned;
}

/** تنظيف البريد الإلكتروني والتحقق من شكله. */
export function normalizeEmail(input: string): string | null {
  const v = input.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : null;
}

/** تنظيف الموقع الإلكتروني وإضافة https إن لزم. */
export function normalizeWebsite(input: string): string | null {
  const v = input.trim();
  if (!v) return null;
  const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v.replace(/^\/+/, '')}`;
  try {
    const u = new URL(withScheme);
    if (!u.hostname.includes('.')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

const ORG_TYPE_ALIASES: Record<string, string> = {
  school: 'school',
  مدرسة: 'school',
  مدرسه: 'school',
  مدارس: 'school',
  basic_education: 'school',
  university: 'university',
  جامعة: 'university',
  جامعات: 'university',
  college: 'institute',
  institute: 'institute',
  معهد: 'institute',
  معاهد: 'institute',
  'كلية / معهد': 'institute',
  'كلية': 'institute',
  'كليه': 'institute',
  training_center: 'training_center',
  'مركز تدريب': 'training_center',
  language_center: 'language_center',
  'مركز لغة': 'language_center',
  'مركز لغات': 'language_center',
  quran_center: 'quran_center',
  'مركز تحفيظ': 'quran_center',
  'مركز قرآن': 'quran_center',
  nursery: 'nursery',
  kindergarten: 'nursery',
  روضة: 'nursery',
  حضانة: 'nursery',
  academy: 'academy',
  أكاديمية: 'academy',
  اكاديمية: 'academy',
  other: 'other',
};

/** تحويل نوع المؤسسة من أي مصدر إلى نوع قاعدة البيانات. */
export function mapOrgType(input: string | undefined | null): string {
  if (!input) return 'other';
  const raw = input.trim().toLowerCase();
  return ORG_TYPE_ALIASES[raw] ?? ORG_TYPE_ALIASES[normalizeArabic(input).toLowerCase()] ?? 'other';
}

/** خريطة أنواع OSM (amenity) إلى أنواع قاعدة البيانات. */
export function mapOsmAmenity(amenity: string | undefined | null, name?: string): string {
  switch ((amenity ?? '').toLowerCase()) {
    case 'school':
      return 'school';
    case 'university':
      return 'university';
    case 'college':
      return 'institute';
    case 'kindergarten':
      return 'nursery';
    default: {
      // في حال غياب الوسم نستنتج من الاسم، ويبقى الاستنتاج ظاهرًا كحقل غير مؤكد.
      const n = normalizeArabic(name ?? '');
      if (n.includes('جامعة') || n.includes('جامعات')) return 'university';
      if (n.includes('معهد') || n.includes('كليه') || n.includes('كلية')) return 'institute';
      if (n.includes('روضه') || n.includes('حضانه') || n.includes('رياض اطفال')) return 'nursery';
      if (n.includes('مركز لغات') || n.includes('مركز لغة')) return 'language_center';
      if (n.includes('تحفيظ') || n.includes('قران')) return 'quran_center';
      return 'school';
    }
  }
}

/** بصمة قصيرة حتمية (FNV-1a) لتوليد معرف خارجي للسجلات اليدوية التي بلا معرف. */
export function stableHash(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** تقريب المسافة بين نقطتين بالكيلومتر (للمقارنة عند كشف التعارض الجغرافي). */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}
