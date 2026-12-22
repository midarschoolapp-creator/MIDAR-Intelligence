/**
 * مستخرج بيانات التواصل من صفحة HTML:
 * - أرقام الهاتف بصيغ اليمن (محلية/دولية/أرضي) وروابط tel:
 * - روابط واتساب (wa.me / api.whatsapp.com / whatsapp://)
 * - البريد الإلكتروني (mailto: والنص)
 * - العناوين (JSON-LD ووسم address وسطور «العنوان:»)
 * - روابط الحسابات العامة على المنصات
 * كل معلومة تحمل رابط الصفحة والنص الذي وردت فيه.
 */

import {
  decodeEntities,
  extractHrefs,
  extractLinks,
  extractMetaDescription,
  extractTitle,
  htmlToText,
  parseJsonLd,
  resolveUrl,
  stripHidden,
  type ParsedLink,
} from './html';
import type { ContactHit, EvidenceChannel, SourceKind } from './types';

export const PHONE_REGEX_TEXT = /(\+?\d[\d \t\-().]{5,17}\d)/g;
const EMAIL_REGEX = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

const ARABIC_DIGIT_ZERO = 0x0660;
const PERSIAN_DIGIT_ZERO = 0x06f0;

/** توحيد الأرقام العربية والفارسية إلى أرقام لاتينية (بنفس طول النص). */
export function normalizeDigits(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.codePointAt(0)!;
    if (code >= ARABIC_DIGIT_ZERO && code <= ARABIC_DIGIT_ZERO + 9) out += String(code - ARABIC_DIGIT_ZERO);
    else if (code >= PERSIAN_DIGIT_ZERO && code <= PERSIAN_DIGIT_ZERO + 9) out += String(code - PERSIAN_DIGIT_ZERO);
    else out += ch;
  }
  return out;
}

export interface NormalizedPhone {
  /** الصيغة الدولية الموحدة مثل +967771234567 */
  value: string;
  kind: 'mobile' | 'landline';
}

/** تحويل رقم يمني (بأي صيغة شائعة) إلى +967... أو null إن لم يكن رقمًا صالحًا. */
export function normalizePhone(raw: string): NormalizedPhone | null {
  let digits = normalizeDigits(raw).replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 16) return null;
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (new Set(digits).size <= 2) return null; // أرقام مثل 000000000 أو 777777777

  if (digits.startsWith('967')) {
    const rest = digits.slice(3);
    if (rest.length === 9 && rest.startsWith('7')) return { value: `+967${rest}`, kind: 'mobile' };
    if (rest.length === 8 && rest.startsWith('7')) return { value: `+967${rest}`, kind: 'mobile' };
    if (rest.length >= 7 && rest.length <= 8 && /^[1-8]/.test(rest)) return { value: `+967${rest}`, kind: 'landline' };
    return null;
  }
  if (digits.length === 10 && digits.startsWith('07')) return { value: `+967${digits.slice(1)}`, kind: 'mobile' };
  if (digits.length === 9 && digits.startsWith('7')) return { value: `+967${digits}`, kind: 'mobile' };
  if (digits.length >= 8 && digits.length <= 9 && /^0[1-8]/.test(digits)) {
    return { value: `+967${digits.slice(1)}`, kind: 'landline' };
  }
  // أرضي محلي قصير يبدأ بصفر (مثل 0130568) — يُقبل فقط عند وجود كلمة «هاتف» بجانبه.
  if (digits.length === 7 && /^0[1-8]/.test(digits)) {
    return { value: `+967${digits.slice(1)}`, kind: 'landline' };
  }
  if (digits.length === 7 && /^[1-8]/.test(digits)) return { value: `+967${digits}`, kind: 'landline' };
  return null;
}

/** استخراج رقم من رابط واتساب (wa.me أو api.whatsapp.com أو whatsapp://). */
export function extractWhatsappNumber(href: string): string | null {
  const decoded = decodeEntities(href).trim();
  const patterns = [
    /wa\.me\/(?:\+)?(\d{6,15})/i,
    /(?:api|web)\.whatsapp\.com\/send\/?\?(?:[^#\s]*?&)?phone=(\d{6,15})/i,
    /whatsapp:\/\/send\/?\?(?:[^#\s]*?&)?phone=(\d{6,15})/i,
  ];
  for (const re of patterns) {
    const m = re.exec(decoded);
    if (m?.[1]) return m[1];
  }
  return null;
}

export interface SocialInfo {
  platform: string;
  url: string;
}

const SOCIAL_PLATFORMS: Array<{ platform: string; match: (host: string) => boolean }> = [
  { platform: 'facebook', match: (h) => h === 'facebook.com' || h.endsWith('.facebook.com') || h === 'fb.com' || h.endsWith('.fb.com') },
  { platform: 'instagram', match: (h) => h === 'instagram.com' || h.endsWith('.instagram.com') },
  { platform: 'youtube', match: (h) => h === 'youtube.com' || h.endsWith('.youtube.com') || h === 'youtu.be' },
  { platform: 'tiktok', match: (h) => h === 'tiktok.com' || h.endsWith('.tiktok.com') },
  { platform: 'telegram', match: (h) => h === 't.me' || h === 'telegram.me' || h === 'telegram.dog' },
  { platform: 'linkedin', match: (h) => h === 'linkedin.com' || h.endsWith('.linkedin.com') },
  { platform: 'twitter', match: (h) => h === 'twitter.com' || h === 'x.com' || h === 'mobile.twitter.com' },
  { platform: 'google_maps', match: (h) => h === 'maps.app.goo.gl' || h === 'goo.gl' || h === 'maps.google.com' || h === 'google.com' || h.endsWith('.google.com') },
];

export const PLATFORM_LABELS: Record<string, string> = {
  facebook: 'فيسبوك',
  instagram: 'إنستغرام',
  youtube: 'يوتيوب',
  tiktok: 'تيك توك',
  telegram: 'تيليغرام',
  linkedin: 'لينكدإن',
  twitter: 'إكس (تويتر)',
  google_maps: 'خرائط جوجل',
};

const SOCIAL_REJECT_PATTERNS = [
  /\/sharer/i,
  /\/share(?:\.php|\/|\?|$)/i,
  /\/dialog\//i,
  /\/plugins\//i,
  /\/tr\/?\?/i,
  /\/intent\//i,
  /\/login\b/i,
  /\/signup\b/i,
  /\/policies\b/i,
  /\/privacy\b/i,
  /\/help\b/i,
  /\/shareArticle/i,
  /\/feed\//i,
  /\/results\?/i,
  /\/addstickers/i,
  /\/joinchat/i,
  /\/hashtag\//i,
  /\/explore\//i,
  /\/maps\/(?:search|dir)\b/i,
  /\/maps\/place\//i,
  /\/posts?\//i,
  /\/videos?\//i,
  /\/photos?\//i,
  /\/reels?\//i,
  /\/permalink\//i,
  /\/stor(?:y|ies)\//i,
  /\/p\//i,
  /\/status\//i,
  /\/groups?\//i,
  /\/events?\//i,
  /\/share_channel/i,
  /\/l\.php/i,
  /\/reg\/?(?:\?|$)/i,
  /\/lite\/?(?:\?|$)/i,
  /\/pages\/create/i,
  /\/terms\b/i,
  /\/about\/?(?:\?|$)/i,
  /\/careers?\/?(?:\?|$)/i,
  /\/brand\//i,
  /\/ad_campaign/i,
  /\/business\/?(?:\?|$)/i,
  /\/developers?\//i,
  /\/s\/desktop\//i,
  /\/settings\b/i,
  /\/messages\b/i,
  /\/notifications\b/i,
  /\/recover\b/i,
  /\/checkpoint\b/i,
  /\/ads?\//i,
  /\/watch\/?(?:\?|$)/i,
];
const ASSET_PATH_RE = /\.(?:png|jpe?g|gif|svg|webp|ico|css|js|woff2?|ttf)$/i;

/** توحيد رابط حساب اجتماعي للمقارنة ومنع التكرار. */
export function normalizeSocialUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    let host = u.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    if (host === 'fb.com') host = 'facebook.com';
    if (host === 'x.com' || host === 'mobile.twitter.com') host = 'twitter.com';
    let path = u.pathname.replace(/\/+$/, '');
    if (host === 't.me' && path.startsWith('/s/')) path = path.slice(2);
    if (!path) path = '';
    let query = '';
    if (host.endsWith('facebook.com') && u.searchParams.get('id')) query = `?id=${u.searchParams.get('id')}`;
    if (host.endsWith('youtube.com') && u.pathname === '/watch' && u.searchParams.get('v')) query = `?v=${u.searchParams.get('v')}`;
    if (host.endsWith('google.com') && u.pathname.startsWith('/maps')) query = u.search;
    return decodeURIComponent(`https://${host}${path}${query}`);
  } catch {
    return rawUrl;
  }
}

/** هل الرابط حساب/صفحة على منصة عامة؟ يعيد اسم المنصة والرابط الموحّد. */
export function detectSocialUrl(rawUrl: string): SocialInfo | null {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  const host = u.hostname.toLowerCase();
  if (/^(?:l|lm)\.facebook\.com$/.test(host)) return null;
  if (ASSET_PATH_RE.test(u.pathname)) return null;
  // t.me/s/... قائمة منشورات قناة وليست رابط حساب.
  if (host === 't.me' && /^\/s\//i.test(u.pathname)) return null;
  if (SOCIAL_REJECT_PATTERNS.some((re) => re.test(u.pathname + u.search))) return null;
  for (const entry of SOCIAL_PLATFORMS) {
    if (!entry.match(host)) continue;
    if (entry.platform === 'google_maps') {
      const isMaps = host === 'maps.app.goo.gl' || host === 'maps.google.com' || (host === 'goo.gl' && u.pathname.startsWith('/maps')) || (host.endsWith('google.com') && u.pathname.startsWith('/maps')) || (host.endsWith('google.com') && u.searchParams.get('q') && u.pathname === '/maps');
      if (!isMaps) return null;
    }
    if (entry.platform === 'twitter' && host === 'x.com') {
      return { platform: entry.platform, url: normalizeSocialUrl(rawUrl) };
    }
    // روابط الصفحة الشخصية/الحساب فقط: يجب أن يحتوي المسار شيئًا.
    if (entry.platform !== 'google_maps' && !u.pathname.replace(/\/+$/, '')) return null;
    return { platform: entry.platform, url: normalizeSocialUrl(rawUrl) };
  }
  return null;
}

function collapse(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function snippetAround(text: string, start: number, end: number, radius = 70): string {
  const from = Math.max(0, start - radius);
  const to = Math.min(text.length, end + radius);
  const core = collapse(text.slice(from, to));
  return `${from > 0 ? '…' : ''}${core}${to < text.length ? '…' : ''}`.slice(0, 300);
}

const JUNK_EMAIL_DOMAINS = new Set([
  'example.com',
  'example.org',
  'example.net',
  'domain.com',
  'email.com',
  'yourdomain.com',
  'test.com',
  'localhost',
  'sentry.io',
  'wixpress.com',
]);
const JUNK_EMAIL_DOMAIN_SUFFIXES = ['.sentry.io', '.wixpress.com'];
const JUNK_EMAIL_LOCAL = /^(u003|cdn|static|assets|sentry|noreply|no-reply|donotreply)/i;
const JUNK_EMAIL_EXT = /\.(png|jpe?g|gif|svg|webp|ico|css|js|woff2?|ttf|pdf)$/i;
const JUNK_EMAIL_LOCAL_EXT = /\.(png|jpe?g|gif|svg|webp|ico|css|js)$/i;

export function isLikelyEmail(email: string): boolean {
  const e = email.trim().toLowerCase();
  if (e.length < 6 || e.length > 80) return false;
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e)) return false;
  if (JUNK_EMAIL_EXT.test(e) || JUNK_EMAIL_LOCAL_EXT.test(e)) return false;
  const domain = e.slice(e.indexOf('@') + 1);
  if (JUNK_EMAIL_DOMAINS.has(domain)) return false;
  if (JUNK_EMAIL_DOMAIN_SUFFIXES.some((suffix) => domain.endsWith(suffix))) return false;
  if (JUNK_EMAIL_LOCAL.test(e)) return false;
  return true;
}

const WHATSAPP_WINDOW = /واتس|واتساب|whatsapp|wa\.me/i;
const PHONE_WINDOW = /هاتف|هواتف|الثابت|ثابت|تلفون|تليفون|جوال|موبايل|اتصل|اتصال|تواصل|للتواصل|للاستفسار|استفسار|أرقام|ارقام|رقم|phone|tel\b|mobile|call\b/i;

const PHONE_CONFIDENCE_DEFAULT = 68;
const PHONE_CONFIDENCE_HINT = 80;

export interface ExtractedPage {
  title: string;
  description: string;
  hits: ContactHit[];
  links: ParsedLink[];
  contactHints: number;
  textLength: number;
}

export interface ExtractOptions {
  url: string;
  html: string;
  kind: SourceKind;
  platform?: string;
  pageTitle?: string;
  /** سقف الثقة (يُستخدم لمقتطفات نتائج البحث حتى لا تُعامل كصفحة مفتوحة). */
  confidenceCap?: number;
}

/** استخراج كل بيانات التواصل من صفحة HTML. */
export function extractContactsFromPage(options: ExtractOptions): ExtractedPage {
  const { url, html, kind, platform } = options;
  const title = extractTitle(html) || options.pageTitle || '';
  const description = extractMetaDescription(html);
  const text = htmlToText(html);
  const hits: ContactHit[] = [];
  const byKey = new Map<string, number>();

  const addHit = (hit: ContactHit) => {
    if (options.confidenceCap !== undefined) {
      hit = { ...hit, confidence: Math.min(hit.confidence, options.confidenceCap) };
    }
    if (hit.evidenceText.length > 300) hit = { ...hit, evidenceText: hit.evidenceText.slice(0, 300) };
    const key = `${hit.channel}|${hit.normalizedValue}`;
    if (hit.channel === 'phone') {
      if (byKey.has(`whatsapp|${hit.normalizedValue}`)) return;
    }
    if (hit.channel === 'whatsapp') {
      // رقم الواتساب يغني عن تسجيله كهاتف عادي، ونحتفظ بدليل الواتساب نفسه.
      const phoneKey = `phone|${hit.normalizedValue}`;
      const phoneIdx = byKey.get(phoneKey);
      if (phoneIdx !== undefined) {
        hits[phoneIdx] = hit;
        byKey.delete(phoneKey);
        byKey.set(key, phoneIdx);
        return;
      }
    }
    const existingIdx = byKey.get(key);
    if (existingIdx !== undefined) {
      if (hit.confidence > hits[existingIdx].confidence) hits[existingIdx] = hit;
      return;
    }
    byKey.set(key, hits.length);
    hits.push(hit);
  };

  // 1) الروابط: tel / mailto / whatsapp / حسابات عامة
  const rawHrefs = extractHrefs(html);
  const linkHrefs: string[] = [];
  for (const raw of rawHrefs) linkHrefs.push(raw);
  for (const raw of linkHrefs) {
    const lower = raw.toLowerCase();
    if (lower.startsWith('tel:')) {
      const rawNumber = decodeURIComponent(raw.slice(4));
      const phone = normalizePhone(rawNumber);
      if (phone) {
        addHit({
          channel: 'phone',
          value: phone.value,
          normalizedValue: phone.value,
          label: phone.kind === 'mobile' ? 'هاتف/جوال' : 'هاتف ثابت',
          sourceKind: kind,
          platform,
          sourceUrl: url,
          pageTitle: title,
          evidenceText: `رابط اتصال مباشر (tel:) في الصفحة: ${raw.slice(0, 160)}`,
          confidence: 85,
        });
      }
      continue;
    }
    const waNumber = extractWhatsappNumber(raw);
    if (waNumber) {
      const phone = normalizePhone(waNumber);
      if (phone) {
        addHit({
          channel: 'whatsapp',
          value: phone.value,
          normalizedValue: phone.value,
          label: 'واتساب (رابط مباشر)',
          sourceKind: kind,
          platform,
          sourceUrl: url,
          pageTitle: title,
          evidenceText: `رابط واتساب في الصفحة: ${raw.slice(0, 160)}`,
          confidence: 90,
        });
      }
      continue;
    }
    if (lower.startsWith('mailto:')) {
      const body = decodeURIComponent(raw.slice(7)).split('?')[0];
      for (const part of body.split(/[,;]/)) {
        const email = part.trim().toLowerCase();
        if (isLikelyEmail(email)) {
          addHit({
            channel: 'email',
            value: email,
            normalizedValue: email,
            label: 'بريد إلكتروني',
            sourceKind: kind,
            platform,
            sourceUrl: url,
            pageTitle: title,
            evidenceText: `رابط بريد مباشر (mailto:) في الصفحة: ${raw.slice(0, 160)}`,
            confidence: 85,
          });
        }
      }
      continue;
    }
    if (lower.startsWith('#')) continue;
    const abs = resolveUrl(raw, url);
    if (!abs) continue;
    const social = detectSocialUrl(abs);
    if (social) {
      addHit({
        channel: 'social',
        value: social.url,
        normalizedValue: social.url,
        label: PLATFORM_LABELS[social.platform] ?? social.platform,
        platform: social.platform,
        sourceKind: kind,
        sourceUrl: url,
        pageTitle: title,
        evidenceText: `رابط حساب ${PLATFORM_LABELS[social.platform] ?? social.platform} موجود في الصفحة`,
        confidence: 80,
      });
    }
  }

  // 2) أرقام الهاتف من النص المرئي
  const normalizedText = normalizeDigits(text);
  // فاصل بين الأرقام: "0142 - 0142" أو "0142 / 0142" = رقمان مختلفان وليس رقمًا واحدًا.
  // نستبدل الفاصل بأسطر بنفس الطول حتى تبقى مواضع النص (الدليل) صحيحة.
  const scanText = normalizedText.replace(/\s[-–—/]\s/g, (m) => '\n'.repeat(m.length));
  const masked = scanText
    .replace(/https?:\/\/[^\s]+|www\.[^\s]+/gi, (m) => ' '.repeat(m.length))
    .replace(EMAIL_REGEX, (m) => ' '.repeat(m.length));
  PHONE_REGEX_TEXT.lastIndex = 0;
  let pm: RegExpExecArray | null;
  while ((pm = PHONE_REGEX_TEXT.exec(masked)) !== null) {
    const raw = pm[0];
    const phone = normalizePhone(raw);
    if (!phone) continue;
    const start = pm.index;
    const end = start + raw.length;
    // سياق الرقم: سطره نفسه أولًا، ثم نافذة ضيقة جدًا حوله (حتى لا تتلوث من سطر مجاور).
    const lineStart = normalizedText.lastIndexOf('\n', start - 1) + 1;
    const lineEndIdx = normalizedText.indexOf('\n', end);
    const lineEnd = lineEndIdx === -1 ? normalizedText.length : lineEndIdx;
    const lineText = normalizedText.slice(lineStart, lineEnd);
    const narrowWindow = normalizedText.slice(Math.max(lineStart, start - 20), Math.min(lineEnd, end + 20));
    // «واتساب» تُحسب فقط إذا وردت كعنوان مباشر قبل الرقم (مثل «واتساب: 077...»)،
    // ولا تُحسب إذا كانت تسبقها أرقام أخرى في نفس السطر (حتى لا يُصنَّف هاتف أرضي كواتساب).
    const beforeText = lineText.slice(Math.max(0, start - lineStart - 35), start - lineStart);
    const whatsHint = WHATSAPP_WINDOW.test(beforeText) && !/\d/.test(beforeText);
    const phoneHint = PHONE_WINDOW.test(lineText) || PHONE_WINDOW.test(narrowWindow);
    // رقم أرضي محلي يبدأ بصفر وطوله 8–9 أرقام (مثل 01423825) واضح بذاته ولا يحتاج كلمة «هاتف» بجانبه.
    const localLandline = /^0[1-8]\d{6,7}$/.test(raw.replace(/\D/g, ''));
    if (phone.kind === 'landline' && !phoneHint && !localLandline) continue;
    const evidenceText = snippetAround(text, start, end);
    if (whatsHint) {
      addHit({
        channel: 'whatsapp',
        value: phone.value,
        normalizedValue: phone.value,
        label: 'واتساب (معلن في نص الصفحة)',
        sourceKind: kind,
        platform,
        sourceUrl: url,
        pageTitle: title,
        evidenceText,
        confidence: 80,
      });
    } else {
      addHit({
        channel: 'phone',
        value: phone.value,
        normalizedValue: phone.value,
        label: phone.kind === 'mobile' ? 'هاتف/جوال' : 'هاتف ثابت',
        sourceKind: kind,
        platform,
        sourceUrl: url,
        pageTitle: title,
        evidenceText,
        confidence: phoneHint ? PHONE_CONFIDENCE_HINT : PHONE_CONFIDENCE_DEFAULT,
      });
    }
  }

  // 3) البريد الإلكتروني من النص + رسائل Cloudflare المحمية بترميز cfemail
  const cfEmailRe = /(?:data-cfemail\s*=\s*["']|\/cdn-cgi\/l\/email-protection#)([0-9a-fA-F]{8,})/g;
  let cfm: RegExpExecArray | null;
  while ((cfm = cfEmailRe.exec(html)) !== null) {
    const email = decodeCfEmail(cfm[1]);
    if (email && isLikelyEmail(email)) {
      addHit({
        channel: 'email',
        value: email,
        normalizedValue: email,
        label: 'بريد إلكتروني (محمي بترميز Cloudflare)',
        sourceKind: kind,
        platform,
        sourceUrl: url,
        pageTitle: title,
        evidenceText: `بريد إلكتروني ظاهر في الصفحة بترميز حماية Cloudflare (data-cfemail) وفُكّ ترميزه: ${email}`,
        confidence: 82,
      });
    }
  }
  const maskedForEmail = normalizedText.replace(/https?:\/\/[^\s]+|www\.[^\s]+/gi, (m) => ' '.repeat(m.length));
  EMAIL_REGEX.lastIndex = 0;
  let em: RegExpExecArray | null;
  while ((em = EMAIL_REGEX.exec(maskedForEmail)) !== null) {
    const email = em[0].toLowerCase().replace(/[.,;:]+$/, '');
    if (!isLikelyEmail(email)) continue;
    addHit({
      channel: 'email',
      value: email,
      normalizedValue: email,
      label: 'بريد إلكتروني',
      sourceKind: kind,
      platform,
      sourceUrl: url,
      pageTitle: title,
      evidenceText: snippetAround(text, em.index, em.index + em[0].length),
      confidence: 72,
    });
  }

  // 4) العنوان: JSON-LD، وسم <address>، وسطور «العنوان:»
  const addresses: string[] = [];
  const pushAddress = (value: string, confidence: number, evidenceText: string) => {
    const clean = collapse(value).replace(/^[.\-–—_|]+\s*/, '').slice(0, 200);
    if (clean.length < 8) return;
    const letterCount = (clean.match(/\p{L}/gu) ?? []).length;
    if (letterCount < 5) return;
    if (letterCount / clean.length < 0.35) return;
    if (addresses.some((a) => a.includes(clean) || clean.includes(a))) return;
    addresses.push(clean);
    addHit({
      channel: 'address',
      value: clean,
      normalizedValue: normalizeAddressKey(clean),
      label: 'عنوان',
      sourceKind: kind,
      platform,
      sourceUrl: url,
      pageTitle: title,
      evidenceText,
      confidence,
    });
  };

  for (const obj of parseJsonLd(html)) {
    const address = obj.address;
    const candidates = Array.isArray(address) ? address : address ? [address] : [];
    for (const candidate of candidates) {
      if (typeof candidate === 'string') {
        pushAddress(candidate, 70, 'بيانات منظمة (JSON-LD) في الصفحة');
      } else if (candidate && typeof candidate === 'object') {
        const a = candidate as Record<string, unknown>;
        const parts = [a.streetAddress, a.addressLocality, a.addressRegion, a.addressCountry]
          .filter((x): x is string => typeof x === 'string' && x.trim() !== '')
          .join('، ');
        if (parts) pushAddress(parts, 70, 'بيانات منظمة (JSON-LD) في الصفحة');
      }
    }
    for (const key of ['telephone', 'email'] as const) {
      const value = obj[key];
      if (typeof value !== 'string') continue;
      if (key === 'telephone') {
        const phone = normalizePhone(value);
        if (phone) {
          addHit({
            channel: 'phone',
            value: phone.value,
            normalizedValue: phone.value,
            label: 'هاتف (بيانات منظمة)',
            sourceKind: kind,
            platform,
            sourceUrl: url,
            pageTitle: title,
            evidenceText: `بيانات منظمة (JSON-LD): ${key}=${value}`.slice(0, 200),
            confidence: 78,
          });
        }
      } else {
        const email = value.trim().toLowerCase();
        if (isLikelyEmail(email)) {
          addHit({
            channel: 'email',
            value: email,
            normalizedValue: email,
            label: 'بريد إلكتروني (بيانات منظمة)',
            sourceKind: kind,
            platform,
            sourceUrl: url,
            pageTitle: title,
            evidenceText: `بيانات منظمة (JSON-LD): ${key}=${value}`.slice(0, 200),
            confidence: 78,
          });
        }
      }
    }
  }

  const cleanedHtml = stripHidden(html);
  const addressTagRe = /<address\b[^>]*>([\s\S]*?)<\/address\s*>/gi;
  let am: RegExpExecArray | null;
  while ((am = addressTagRe.exec(cleanedHtml)) !== null) {
    const addressText = htmlToText(am[1]);
    if (addressText && addressText.length <= 220) {
      pushAddress(addressText, 65, `وسم <address> في الصفحة: ${collapse(addressText).slice(0, 160)}`);
    }
  }

  const addressLineRe =
    /(?:^|\n)\s*(?:العنوان|عنوان المدرسة|عنوان المؤسسة|الموقع الجغرافي|العنوان الوطني|موقع المدارس|موقع المدرسة|موقع المؤسسة|الفرع الرئيسي|الفرع)\s*[:\-–—]?\s*([^\n]{6,160})/g;
  let al: RegExpExecArray | null;
  while ((al = addressLineRe.exec(text)) !== null) {
    pushAddress(al[1], 65, collapse(al[0]).slice(0, 200));
  }

  // 5) مؤشرات وجود بيانات تواصل (لكشف «الموقع فيه تواصل والاستخراج فشل»)
  let contactHints = 0;
  for (const raw of linkHrefs) {
    const lower = raw.toLowerCase();
    if (lower.startsWith('tel:') || lower.startsWith('mailto:') || extractWhatsappNumber(raw)) contactHints += 1;
  }
  const hintMatches = normalizedText.match(/اتصل بنا|تواصل معنا|وسائل التواصل|واتساب|whatsapp|هاتف|تلفون|جوال|بريد إلكتروني|للتواصل|للاستفسار|contact us/gi);
  contactHints += Math.min(hintMatches?.length ?? 0, 12);

  const links = extractLinks(html, url);

  return {
    title,
    description,
    hits,
    links,
    contactHints: Math.min(contactHints, 25),
    textLength: text.length,
  };
}

/** فكّ ترميز البريد المحمي بـ Cloudflare (data-cfemail أو /cdn-cgi/l/email-protection#). */
export function decodeCfEmail(encoded: string): string | null {
  const hex = encoded.trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(hex) || hex.length < 6 || hex.length % 2 !== 0) return null;
  const key = parseInt(hex.slice(0, 2), 16);
  let out = '';
  for (let i = 2; i < hex.length; i += 2) {
    out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out) ? out.toLowerCase() : null;
}

export function normalizeAddressKey(address: string): string {
  return collapse(normalizeDigits(address))
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .slice(0, 120);
}
