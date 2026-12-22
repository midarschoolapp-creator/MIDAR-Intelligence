/**
 * مزودو البحث على الويب:
 * - DuckDuckGo Lite (مجاني بلا مفتاح؛ robots.txt يسمح بجلب كل المسارات).
 * - Brave Search API (اختياري عند توفر BRAVE_SEARCH_API_KEY؛ الخطة المجانية المحدودة).
 * النتائج هنا مجرد مؤشرات؛ المحرك يفتح الصفحة ويستخرج منها البيانات.
 */

import { USER_AGENT } from '@madar/sources';
import { decodeEntities, htmlToText } from './html';
import type { SearchProvider, SearchResultItem } from './types';

const DDG_LITE_URL = 'https://lite.duckduckgo.com/lite/';

function resolveDdgUrl(raw: string): string | null {
  let href = decodeEntities(raw).trim();
  if (!href) return null;
  if (href.startsWith('//')) href = `https:${href}`;
  try {
    let u = new URL(href);
    if (/(^|\.)duckduckgo\.com$/i.test(u.hostname)) {
      const uddg = u.searchParams.get('uddg');
      if (uddg) {
        const decoded = decodeURIComponent(uddg);
        if (/^https?:\/\//i.test(decoded)) u = new URL(decoded);
        else return null;
      } else {
        return null;
      }
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** تحليل صفحة نتائج DuckDuckGo Lite إلى نتائج منظمة. */
export function parseDuckDuckGoLite(html: string, max = 10): SearchResultItem[] {
  const anchors: Array<{ start: number; end: number; href: string; title: string }> = [];
  const anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi;
  let m: RegExpExecArray | null;
  while ((m = anchorRe.exec(html)) !== null) {
    const attrs = m[1];
    if (!/class\s*=\s*['"][^'"]*result-link/i.test(attrs)) continue;
    const hrefMatch = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    const href = hrefMatch?.[1] ?? hrefMatch?.[2];
    if (!href) continue;
    const url = resolveDdgUrl(href);
    if (!url) continue;
    const title = htmlToText(m[2]).replace(/\s+/g, ' ').trim();
    anchors.push({ start: m.index, end: m.index + m[0].length, href: url, title });
  }

  const snippets: Array<{ index: number; text: string }> = [];
  const snippetRe = /<td\b[^>]*class\s*=\s*['"][^'"]*result-snippet[^'"]*['"][^>]*>([\s\S]*?)<\/td\s*>/gi;
  while ((m = snippetRe.exec(html)) !== null) {
    snippets.push({ index: m.index, text: htmlToText(m[1]).replace(/\s+/g, ' ').trim() });
  }

  const out: SearchResultItem[] = [];
  for (let i = 0; i < anchors.length && out.length < max; i += 1) {
    const a = anchors[i];
    const nextStart = anchors[i + 1]?.start ?? html.length;
    const snip = snippets.find((s) => s.index > a.end && s.index < nextStart);
    out.push({ url: a.href, title: a.title.slice(0, 200), snippet: snip?.text.slice(0, 400) ?? '' });
  }
  return out;
}

export interface SearchProviderDeps {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export function createDuckDuckGoProvider(deps: SearchProviderDeps = {}): SearchProvider {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? 12_000;
  return {
    name: 'duckduckgo_lite',
    async search(query: string): Promise<SearchResultItem[]> {
      const res = await fetchImpl(DDG_LITE_URL, {
        method: 'POST',
        headers: {
          'User-Agent': USER_AGENT,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'ar,en;q=0.6',
        },
        body: `q=${encodeURIComponent(query)}&kl=ye-ar`,
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`DDG_HTTP_${res.status}`);
      const html = await res.text();
      const items = parseDuckDuckGoLite(html, 10);
      if (items.length === 0 && /anomaly|challenge|captcha|robot/i.test(html)) {
        throw new Error('DDG_BLOCKED');
      }
      return items;
    },
  };
}

interface BraveWebResponse {
  web?: { results?: Array<{ url?: string; title?: string; description?: string }> };
}

export function createBraveSearchProvider(apiKey: string, deps: SearchProviderDeps = {}): SearchProvider {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? 12_000;
  return {
    name: 'brave_search',
    async search(query: string): Promise<SearchResultItem[]> {
      const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=10&country=YE&search_lang=ar&safesearch=moderate`;
      const res = await fetchImpl(url, {
        headers: { Accept: 'application/json', 'X-Subscription-Token': apiKey },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`BRAVE_HTTP_${res.status}`);
      const json = (await res.json()) as BraveWebResponse;
      return (json.web?.results ?? []).slice(0, 10).map((r) => ({
        url: r.url ?? '',
        title: htmlToText(r.title ?? '').slice(0, 200),
        snippet: htmlToText(r.description ?? '').slice(0, 400),
      })).filter((r) => r.url);
    },
  };
}

interface SerperResponse {
  organic?: Array<{ link?: string; title?: string; snippet?: string }>;
}

/** Serper.dev (نتائج Google؛ خطة مجانية محدودة بدون بطاقة). */
export function createSerperProvider(apiKey: string, deps: SearchProviderDeps = {}): SearchProvider {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? 12_000;
  return {
    name: 'serper',
    async search(query: string): Promise<SearchResultItem[]> {
      const res = await fetchImpl('https://google.serper.dev/search', {
        method: 'POST',
        headers: {
          'X-API-KEY': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ q: query, gl: 'ye', hl: 'ar', num: 10 }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`SERPER_HTTP_${res.status}`);
      const json = (await res.json()) as SerperResponse;
      return (json.organic ?? [])
        .slice(0, 10)
        .map((r) => ({ url: r.link ?? '', title: (r.title ?? '').slice(0, 200), snippet: (r.snippet ?? '').slice(0, 400) }))
        .filter((r) => r.url);
    },
  };
}

interface TavilyResponse {
  results?: Array<{ url?: string; title?: string; content?: string }>;
}

/** Tavily Search API (خطة مجانية شهرية محدودة). */
export function createTavilyProvider(apiKey: string, deps: SearchProviderDeps = {}): SearchProvider {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? 15_000;
  return {
    name: 'tavily',
    async search(query: string): Promise<SearchResultItem[]> {
      const res = await fetchImpl('https://api.tavily.com/search', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, max_results: 10, search_depth: 'basic', country: 'yemen' }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`TAVILY_HTTP_${res.status}`);
      const json = (await res.json()) as TavilyResponse;
      return (json.results ?? [])
        .slice(0, 10)
        .map((r) => ({ url: r.url ?? '', title: (r.title ?? '').slice(0, 200), snippet: (r.content ?? '').slice(0, 400) }))
        .filter((r) => r.url);
    },
  };
}

export interface DefaultSearchOptions {
  /** اسم المزود المطلوب صراحة: serper | tavily | brave | google | ddg */
  provider?: string;
  serperApiKey?: string;
  tavilyApiKey?: string;
  braveApiKey?: string;
  googleApiKey?: string;
  googleCseId?: string;
  fetchImpl?: typeof fetch;
}

/**
 * المزود الافتراضي حسب المفاتيح المتاحة:
 * serper → tavily → brave → google CSE → DuckDuckGo Lite (بلا مفتاح، احتياطي قد يُحجب).
 */
export function createDefaultSearchProvider(options: DefaultSearchOptions = {}): SearchProvider {
  const fetchImpl = options.fetchImpl ?? fetch;
  const wanted = options.provider?.trim().toLowerCase();
  const build = (name: string): SearchProvider | null => {
    switch (name) {
      case 'serper':
        return options.serperApiKey?.trim() ? createSerperProvider(options.serperApiKey.trim(), { fetchImpl }) : null;
      case 'tavily':
        return options.tavilyApiKey?.trim() ? createTavilyProvider(options.tavilyApiKey.trim(), { fetchImpl }) : null;
      case 'brave':
        return options.braveApiKey?.trim() ? createBraveSearchProvider(options.braveApiKey.trim(), { fetchImpl }) : null;
      case 'google':
        return options.googleApiKey?.trim() && options.googleCseId?.trim()
          ? createGoogleCseProvider(options.googleApiKey.trim(), options.googleCseId.trim(), { fetchImpl })
          : null;
      default:
        return null;
    }
  };
  if (wanted && wanted !== 'ddg' && wanted !== 'duckduckgo') {
    const explicit = build(wanted);
    if (explicit) return explicit;
  }
  for (const key of ['serper', 'tavily', 'brave', 'google']) {
    const provider = build(key);
    if (provider) return provider;
  }
  return createDuckDuckGoProvider({ fetchImpl });
}

interface GoogleCseResponse {
  items?: Array<{ link?: string; title?: string; snippet?: string }>;
}

/** Google Programmable Search JSON API (100 استعلامًا يوميًا مجانًا). */
export function createGoogleCseProvider(apiKey: string, cx: string, deps: SearchProviderDeps = {}): SearchProvider {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? 12_000;
  return {
    name: 'google_cse',
    async search(query: string): Promise<SearchResultItem[]> {
      const url = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(apiKey)}&cx=${encodeURIComponent(cx)}&q=${encodeURIComponent(query)}&num=10&hl=ar&gl=ye`;
      const res = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`GOOGLE_CSE_HTTP_${res.status}`);
      const json = (await res.json()) as GoogleCseResponse;
      return (json.items ?? [])
        .slice(0, 10)
        .map((r) => ({ url: r.link ?? '', title: (r.title ?? '').slice(0, 200), snippet: (r.snippet ?? '').slice(0, 400) }))
        .filter((r) => r.url);
    },
  };
}
