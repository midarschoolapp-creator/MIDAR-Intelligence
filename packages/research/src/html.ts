/**
 * أدوات HTML خفيفة بلا مكتبات خارجية (تعمل على Cloudflare Workers).
 */

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  laquo: '«',
  raquo: '»',
  copy: '©',
  reg: '®',
  trade: '™',
  zwnj: '',
  zwj: '',
  lrm: '',
  rlm: '',
};

function safeCodePoint(code: number): string {
  if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return '';
  try {
    return String.fromCodePoint(code);
  } catch {
    return '';
  }
}

export function decodeEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => safeCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => safeCodePoint(Number(dec)))
    .replace(/&([a-zA-Z]+);/g, (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match);
}

/**
 * حذف المحتوى غير المرئي: التعليقات والسكربتات والأنماط.
 * يحذف أيضًا سكربتًا مفتوحًا لم يُغلق (مهم عند اقتطاع صفحة طويلة في منتصف سكربت).
 */
export function stripHidden(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template|iframe)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<(script|style|noscript|svg|template|iframe)\b[\s\S]*$/i, ' ');
}

/** تحويل HTML إلى نص مرئي تقريبي (يحذف السكربتات والأنماط والوسوم). */
export function htmlToText(html: string): string {
  const withoutHidden = stripHidden(html);
  const withBreaks = withoutHidden.replace(
    /<\/?(?:p|div|br|li|tr|td|th|h[1-6]|section|footer|header|nav|ul|ol|table|article|aside|main|address|blockquote)\b[^>]*>/gi,
    '\n',
  );
  const text = decodeEntities(withBreaks.replace(/<[^>]+>/g, ' '));
  return text
    .replace(/[\t\f\v\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/[ ]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractTitle(html: string): string {
  const cleaned = stripHidden(html);
  const title = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(cleaned)?.[1];
  if (title && title.trim()) return decodeEntities(title).replace(/\s+/g, ' ').trim().slice(0, 200);
  const og = extractMetaContent(html, 'og:title');
  return og ? og.slice(0, 200) : '';
}

function extractMetaContent(html: string, name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    new RegExp(`<meta\\b[^>]*(?:property|name)=["']${escaped}["'][^>]*content=["']([^"']*)["'][^>]*>`, 'i'),
    new RegExp(`<meta\\b[^>]*content=["']([^"']*)["'][^>]*(?:property|name)=["']${escaped}["'][^>]*>`, 'i'),
  ];
  for (const re of patterns) {
    const m = re.exec(html);
    if (m?.[1]) return decodeEntities(m[1]).replace(/\s+/g, ' ').trim();
  }
  return '';
}

export function extractMetaDescription(html: string): string {
  const cleaned = stripHidden(html);
  return extractMetaContent(cleaned, 'og:description') || extractMetaContent(cleaned, 'description');
}

/** كل قيم href الخام في الصفحة (بعد فك الترميز). */
export function extractHrefs(html: string): string[] {
  const out: string[] = [];
  const cleaned = stripHidden(html);
  const re = /<a\b[^>]*>|<area\b[^>]*>|<link\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    const hrefMatch = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[0]);
    const raw = hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3];
    if (raw !== undefined) out.push(sanitizeHref(decodeEntities(raw)));
  }
  return out;
}

/** تنظيف href من علامات التنصيص الزائدة التي تُنتجها بعض الصفحات المبنية بجافاسكربت: href=""/contact/"" */
export function sanitizeHref(href: string): string {
  // بعض الصفحات المبنية بجافاسكربت تكتب الروابط بهيئة escape: href=\"/contact/\"
  let value = href.trim().replace(/\\+(["'])/g, '$1').replace(/^\\+|\\+$/g, '').trim();
  for (let i = 0; i < 3; i += 1) {
    const next = value
      .replace(/^["'\u201c\u201d\u2018\u2019]+/, '')
      .replace(/["'\u201c\u201d\u2018\u2019]+$/, '')
      .replace(/^\\+|\\+$/g, '')
      .trim();
    if (next === value) break;
    value = next;
  }
  return value;
}

export interface ParsedLink {
  url: string;
  text: string;
}

export function resolveUrl(href: string, baseUrl: string): string | null {
  if (!href) return null;
  const trimmed = sanitizeHref(href);
  if (!trimmed || trimmed.startsWith('#')) return null;
  if (/^(javascript|data|blob|mailto|tel|whatsapp|sms):/i.test(trimmed)) return null;
  try {
    const u = new URL(trimmed, baseUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    u.hash = '';
    return u.toString();
  } catch {
    return null;
  }
}

/** روابط <a> مع نصها الظاهر، محلولة إلى روابط مطلقة. */
export function extractLinks(html: string, baseUrl: string): ParsedLink[] {
  const out: ParsedLink[] = [];
  const cleaned = stripHidden(html);
  const re = /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    const hrefMatch = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[1]);
    const raw = hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3];
    if (!raw) continue;
    const url = resolveUrl(decodeEntities(raw), baseUrl);
    if (!url) continue;
    const text = decodeEntities(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 200);
    out.push({ url, text });
  }
  return out;
}

/** كتل JSON-LD كمصفوفة كائنات مسطّحة (بما فيها @graph). */
export function parseJsonLd(html: string): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  const re = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(m[1].trim());
    } catch {
      continue;
    }
    const stack: unknown[] = [parsed];
    while (stack.length > 0) {
      const item = stack.pop();
      if (Array.isArray(item)) {
        for (const sub of item) stack.push(sub);
      } else if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        out.push(obj);
        if (obj['@graph']) stack.push(obj['@graph']);
      }
    }
  }
  return out;
}
