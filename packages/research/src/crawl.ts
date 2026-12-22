/**
 * محرك التحقيق متعدد المراحل لمؤسسة واحدة:
 * 1) اكتشاف المصادر (الموقع الرسمي + البحث متعدد الصيغ + الروابط الاجتماعية)
 * 2) فحص المصادر فعليًا (فتح الصفحة الرئيسية والتذييل والقوائم والصفحات الداخلية)
 * 3) استخراج بيانات التواصل مع رابط الصفحة والنص الدليل
 * 4) التحقق (مصدران مستقلان يتفقان = مؤكد) وتمييز حالات النقص بوضوح
 * كل الطلبات تحترم robots.txt ولها مهلة وإعادة محاولة وحدود واضحة للوقت والصفحات.
 */

import { isAllowedByRobots, parseRobots, USER_AGENT } from '@madar/sources';
import {
  detectSocialUrl,
  extractContactsFromPage,
  normalizeSocialUrl,
  PLATFORM_LABELS,
  type ExtractedPage,
} from './extract';
import { htmlToText } from './html';
import { buildSearchQueries, isRelevantSearchResult, normalizeArabicLoose } from './queries';
import { createRobotsChecker } from './robots';
import type {
  ContactHit,
  ContactsStatus,
  EvidenceChannel,
  EvidenceStatus,
  FetchStatus,
  InvestigateResult,
  OrgResearchInput,
  PageRecord,
  ResearchStats,
  RunStatus,
  SearchProvider,
  SearchQueryRecord,
  SearchResultItem,
  SourceKind,
} from './types';

const ASSET_RE = /\.(?:png|jpe?g|gif|svg|webp|ico|css|js|mjs|map|woff2?|ttf|eot|pdf|zip|rar|mp4|mp3|avi|mov|docx?|xlsx?|pptx?)$/i;
const SEARCH_ENGINE_HOSTS = /(^|\.)(duckduckgo\.com|google\.[a-z.]+|bing\.com|search\.brave\.com|yandex\.[a-z.]+|yahoo\.com|startpage\.com|ecosia\.org)$/i;
const DIRECTORY_HOSTS =
  /(^|\.)(schoolandcollegelistings\.com|findglocal\.com|cybo\.com|yellow\.place|yellowpages\.[a-z.]+|waze\.com|foursquare\.com|mapcarta\.com|wikimapia\.org|2gis\.[a-z.]+|tripadvisor\.[a-z.]+|facebook\.com|mdares\.[a-z.]+|ksaschools\.com|togits\.com|hudhudd\.com)$/i;
/** نتائج البحث لا تُستخرج منها بيانات تواصل مباشرة؛ تستخدم فقط لاكتشاف الموقع الرسمي والحسابات العامة. */

const CONTACT_CHANNELS: EvidenceChannel[] = ['phone', 'whatsapp', 'email', 'address'];

export interface InvestigateDeps {
  fetchImpl?: typeof fetch;
  searchProvider?: SearchProvider | null;
  wait?: (ms: number) => Promise<void>;
  now?: () => number;
  robotsCheck?: (url: string) => Promise<'allowed' | 'disallowed' | 'unreachable'>;
  /** فتح الصفحة بمتصفح (JavaScript) وإعادة HTML بعد تنفيذ السكربتات. يعيد null عند الفشل. */
  renderHtml?: (url: string) => Promise<string | null>;
}

export interface InvestigateOptions {
  /** حد صفحات الموقع الرسمي (الصفحة الرئيسية + الداخلية) */
  maxPages?: number;
  /** حد صفحات التواصل الاجتماعي التي تُفتح */
  maxSocialPages?: number;
  /** حد استعلامات البحث */
  maxSearchQueries?: number;
  /** حد صفحات نتائج البحث التي تُفتح */
  maxSearchResultPages?: number;
  maxDepth?: number;
  budgetMs?: number;
  pageTimeoutMs?: number;
  /** رابط موقع يضيفه المستخدم يدويًا */
  websiteOverride?: string | null;
  /** فتح الصفحة الرئيسية بمتصفح دائمًا (للاختبار والتشخيص) */
  forceRender?: boolean;
  /** حد الصفحات التي تُفتح بمتصفح في التحقيق الواحد */
  maxRenderedPages?: number;
}

/** هل الصفحة تعتمد على JavaScript؟ (نص ظاهر شبه معدوم رغم وجود سكربتات) */
export function looksJavaScriptDependent(html: string): boolean {
  const text = htmlToText(html).replace(/\s+/g, ' ').trim();
  if (text.length < 350) return true;
  return false;
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function normalizeUrlKey(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    u.hostname = u.hostname.toLowerCase();
    for (const p of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid']) {
      u.searchParams.delete(p);
    }
    return u.toString().replace(/\/$/, '');
  } catch {
    return rawUrl;
  }
}

export function normalizeWebsite(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let value = raw.trim();
  if (!value) return null;
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  try {
    const u = new URL(value);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (!u.hostname.includes('.')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

const HIGH_LINK_KEYWORDS = ['اتصل', 'اتصال', 'تواصل', 'contact', 'للتواصل', 'للاستفسار', 'استفسار', 'whatsapp', 'واتساب'];
const MEDIUM_LINK_KEYWORDS = [
  'من نحن',
  'عن المدرسه',
  'عن المدرسه',
  'عن المؤسسه',
  'about',
  'الاداره',
  'اداره',
  'management',
  'admin',
  'القبول',
  'التسجيل',
  'قبول',
  'تسجيل',
  'admission',
  'admissions',
  'enroll',
  'وظائف',
  'توظيف',
  'careers',
  'jobs',
  'اعلان',
  'اخبار',
  'news',
  'رسوم',
  'fees',
  'بيانات التواصل',
  'معلومات التواصل',
];

/** درجة أولوية رابط داخلي حسب مساره ونصه. صفر = لا نتبعه. */
export function internalLinkScore(url: string, linkText: string): number {
  let hay = '';
  try {
    const u = new URL(url);
    hay = normalizeArabicLoose(`${decodeURIComponent(u.pathname)} ${u.search}`);
  } catch {
    hay = normalizeArabicLoose(url);
  }
  const text = normalizeArabicLoose(linkText);
  const combined = `${hay} ${text}`;
  let score = 0;
  for (const kw of HIGH_LINK_KEYWORDS) {
    if (combined.includes(normalizeArabicLoose(kw))) score = Math.max(score, 100);
  }
  for (const kw of MEDIUM_LINK_KEYWORDS) {
    if (combined.includes(normalizeArabicLoose(kw))) score = Math.max(score, 45);
  }
  // روابط قصيرة داخلية مثل /contact أو /ar/contact
  if (score === 0 && /\/(contact|contact-us|about|about-us|ar\/contact|ar\/about)(\/|$)/i.test(hay)) score = 90;
  return score;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** استخراج مقتطفات التواصل من نص قصير (مقتطف نتيجة بحث). */
function extractFromSnippet(text: string, sourceUrl: string, kind: SourceKind): ContactHit[] {
  const extracted = extractContactsFromPage({
    url: sourceUrl,
    html: `<p>${escapeHtml(text)}</p>`,
    kind,
    confidenceCap: 55,
  });
  return extracted.hits.map((h) => ({ ...h, sourceUrl, evidenceText: h.evidenceText || text.slice(0, 200) }));
}

function statusForHit(hit: ContactHit): EvidenceStatus {
  if (hit.status) return hit.status;
  if (hit.channel === 'whatsapp') return 'declared_whatsapp';
  return 'single_source';
}

/** دمج الأدلة: إزالة التكرار، وتفضيل مصادر الموقع الرسمي، وكشف اتفاق مصدرين مستقلين. */
export function mergeHits(hits: ContactHit[]): ContactHit[] {
  const groups = new Map<string, ContactHit[]>();
  for (const h of hits) {
    const normalized = h.channel === 'email' ? h.normalizedValue.toLowerCase() : h.normalizedValue;
    const key = `${h.channel}|${normalized}`;
    const list = groups.get(key);
    if (list) list.push(h);
    else groups.set(key, [h]);
  }

  const priority = (kind: SourceKind): number => {
    if (kind === 'homepage' || kind === 'internal_page' || kind === 'official_website') return 3;
    if (kind === 'social') return 2;
    return 1;
  };

  const merged: ContactHit[] = [];
  for (const [key, list] of groups) {
    const channel = key.split('|')[0] as EvidenceChannel;
    if (channel === 'phone') {
      const normalized = key.slice('phone|'.length);
      const whats = groups.get(`whatsapp|${normalized}`);
      // إن وُجد الرقم نفسه كواتساب معلن، لا نعرضه مرتين كهاتف عادي.
      if (whats && whats.length > 0) continue;
    }
    const urls = new Set(list.map((h) => h.sourceUrl));
    const hosts = new Set(list.map((h) => hostOf(h.sourceUrl)).filter(Boolean));
    const best = [...list].sort(
      (a, b) => priority(b.sourceKind) - priority(a.sourceKind) || b.confidence - a.confidence,
    )[0];
    const independentSources = urls.size >= 2 && hosts.size >= 2;
    const verified = independentSources && CONTACT_CHANNELS.includes(channel);
    const status: EvidenceStatus = verified
      ? 'official_verified'
      : channel === 'whatsapp'
        ? 'declared_whatsapp'
        : 'single_source';
    merged.push({
      ...best,
      confidence: verified ? Math.min(100, best.confidence + 8) : best.confidence,
      status,
      timesSeen: urls.size,
    });
  }

  const order: Record<EvidenceChannel, number> = {
    whatsapp: 0,
    phone: 1,
    email: 2,
    address: 3,
    website: 4,
    social: 5,
    other: 6,
  };
  merged.sort((a, b) => order[a.channel] - order[b.channel] || b.confidence - a.confidence);
  return merged;
}

/** تنفيذ التحقيق الكامل على مؤسسة واحدة. لا يلمس قاعدة البيانات (الحفظ في store.ts). */
export async function investigateOrganization(
  org: OrgResearchInput,
  deps: InvestigateDeps = {},
  options: InvestigateOptions = {},
): Promise<InvestigateResult> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const now = deps.now ?? (() => Date.now());
  const wait = deps.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const provider = deps.searchProvider ?? null;
  const robots = createRobotsChecker(fetchImpl);
  const robotsCheck = deps.robotsCheck ?? ((url: string) => robots.check(url));

  const maxPages = Math.max(1, options.maxPages ?? 10);
  const maxSocialPages = Math.max(0, options.maxSocialPages ?? 4);
  const maxSearchQueries = Math.max(0, options.maxSearchQueries ?? 6);
  const maxSearchResultPages = Math.max(0, options.maxSearchResultPages ?? 6);
  const maxDepth = Math.max(0, options.maxDepth ?? 2);
  const budgetMs = Math.max(1000, options.budgetMs ?? 45_000);
  const pageTimeoutMs = Math.max(1000, options.pageTimeoutMs ?? 8000);

  const startedMs = now();
  const deadline = startedMs + budgetMs;
  const startedAt = new Date(startedMs).toISOString();

  const records: PageRecord[] = [];
  const seen = new Map<string, PageRecord>();
  const allHits: ContactHit[] = [];
  const notes: string[] = [];
  const queriesOut: SearchQueryRecord[] = [];
  const socialQueue: Array<{ url: string; platform: string }> = [];
  const socialQueued = new Set<string>();
  const resultQueue: Array<{ url: string; title: string; queryIndex: number }> = [];

  let socialFetched = 0;
  let resultPagesFetched = 0;
  let sitePagesFetched = 0;
  let deadlineHit = false;
  let truncatedSite = false;
  let truncatedSocial = false;
  let timeoutCount = 0;
  let website: string | null = normalizeWebsite(options.websiteOverride ?? org.website ?? null);
  let websiteFromSearch = false;
  let websiteCrawled = false;
  const candidateBox: { current: { url: string; title: string; snippet: string } | null } = { current: null };
  const maxRenderedPages = options.maxRenderedPages ?? 3;
  let renderedPages = 0;

  const timeLeft = () => deadline - now();

  const addSocial = (rawUrl: string, platform: string) => {
    const key = normalizeSocialUrl(rawUrl);
    if (socialQueued.has(key)) return;
    socialQueued.add(key);
    socialQueue.push({ url: rawUrl, platform });
  };

  const fetchPage = async (
    rawUrl: string,
    kind: SourceKind,
    depth: number,
    platform?: string,
  ): Promise<{ record: PageRecord; html: string | null }> => {
    const key = normalizeUrlKey(rawUrl);
    const existing = seen.get(key);
    if (existing) return { record: existing, html: null };
    const record: PageRecord = {
      url: rawUrl,
      normalizedUrl: key,
      kind,
      platform,
      status: 'network_error',
      httpStatus: null,
      title: null,
      depth,
      contactHints: 0,
    };
    seen.set(key, record);
    records.push(record);

    const decision = await robotsCheck(rawUrl);
    if (decision === 'disallowed') {
      record.status = 'robots_disallowed';
      record.error = 'robots.txt يمنع الجلب الآلي';
      return { record, html: null };
    }
    if (decision === 'unreachable') {
      record.status = 'network_error';
      record.error = 'تعذر قراءة robots.txt';
      return { record, html: null };
    }
    if (timeLeft() <= 0) {
      record.status = 'timeout';
      record.error = 'انتهى الوقت المخصص';
      deadlineHit = true;
      timeoutCount += 1;
      return { record, html: null };
    }

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await fetchImpl(rawUrl, {
          headers: {
            'User-Agent': USER_AGENT,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5',
            'Accept-Language': 'ar,en;q=0.8',
          },
          redirect: 'follow',
          signal: AbortSignal.timeout(pageTimeoutMs),
        });
        record.httpStatus = res.status;
        if ((res.status === 429 || res.status >= 500) && attempt === 0) {
          await wait(900);
          continue;
        }
        if (res.status === 404 || res.status === 410) {
          record.status = 'not_found';
          record.error = `HTTP ${res.status}`;
          return { record, html: null };
        }
        if (res.status < 200 || res.status >= 300) {
          record.status = 'http_error';
          record.error = `HTTP ${res.status}`;
          return { record, html: null };
        }
        const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
        if (contentType && !/html|xml|text\/plain/.test(contentType)) {
          record.status = 'not_html';
          record.error = contentType.slice(0, 80);
          return { record, html: null };
        }
        const raw = await res.text();
        let html = raw.length > 800_000 ? raw.slice(0, 800_000) : raw;
        record.status = 'fetched';
        if (res.url && res.url !== rawUrl) record.finalUrl = res.url;
        // الصفحات التي تعمل ببرنامج (JavaScript) تُفتح بمتصفح إذا توفر.
        if (
          deps.renderHtml &&
          renderedPages < maxRenderedPages &&
          (kind === 'homepage' || kind === 'official_website' || kind === 'internal_page') &&
          (options.forceRender || looksJavaScriptDependent(html))
        ) {
          renderedPages += 1;
          try {
            const rendered = await deps.renderHtml(record.finalUrl ?? rawUrl);
            if (rendered && rendered.length > 0) {
              html = rendered.length > 800_000 ? rendered.slice(0, 800_000) : rendered;
              record.rendered = true;
            }
          } catch {
            // نُبقي HTML الثابت كما هو.
          }
        }
        return { record, html };
      } catch (error) {
        const isTimeout = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
        if (attempt === 0) {
          await wait(400);
          continue;
        }
        record.status = isTimeout ? 'timeout' : 'network_error';
        record.error = isTimeout ? 'انتهت مهلة الاتصال' : 'تعذر الاتصال بالخادم';
        if (isTimeout) timeoutCount += 1;
        return { record, html: null };
      }
    }
    return { record, html: null };
  };

  const processPage = (html: string, record: PageRecord): ExtractedPage => {
    const pageUrl = record.finalUrl ?? record.url;
    // بعض الروابط الداخلية تعيد التوجيه إلى نطاق آخر (صفحة مشاركة/تسجيل دخول على منصة اجتماعية).
    // هذه ليست صفحة المؤسسة فلا نستخرج منها أي شيء.
    const siteKey = (host: string) => host.replace(/^(?:www|m|mobile)\./, '');
    if (
      record.kind !== 'social' &&
      record.kind !== 'search_result' &&
      record.finalUrl &&
      siteKey(hostOf(record.finalUrl)) !== siteKey(hostOf(record.url))
    ) {
      record.contactHints = 0;
      record.title = record.title ?? '';
      return { title: '', description: '', hits: [], links: [], contactHints: 0, textLength: 0 };
    }
    const extracted = extractContactsFromPage({
      url: pageUrl,
      html,
      kind: record.kind,
      platform: record.platform,
      pageTitle: typeof record.title === 'string' ? record.title : undefined,
    });
    if (!record.title && extracted.title) record.title = extracted.title;
    record.contactHints = extracted.contactHints;
    for (const hit of extracted.hits) {
      // صفحات المنصات (فيسبوك/يوتيوب...) مليئة بروابط منصتها الداخلية؛ نأخذ منها بيانات التواصل فقط.
      if (record.kind === 'social' && hit.channel === 'social') continue;
      allHits.push({ ...hit, sourceUrl: pageUrl, pageTitle: hit.pageTitle || extracted.title || undefined });
    }
    return extracted;
  };

  const crawlSite = async (startUrl: string, maxSitePages: number): Promise<void> => {
    const host = hostOf(startUrl);
    if (!host) return;
    const queue: Array<{ url: string; depth: number; score: number }> = [{ url: startUrl, depth: 0, score: 1000 }];
    const enqueued = new Set<string>([normalizeUrlKey(startUrl)]);
    let fetchedHere = 0;
    while (queue.length > 0 && fetchedHere < maxSitePages) {
      if (timeLeft() <= 0) {
        deadlineHit = true;
        truncatedSite = true;
        notes.push('انتهى الوقت قبل فحص كل صفحات الموقع الإلكتروني.');
        break;
      }
      queue.sort((a, b) => b.score - a.score || a.depth - b.depth);
      const item = queue.shift()!;
      const { record, html } = await fetchPage(item.url, item.depth === 0 ? 'homepage' : 'internal_page', item.depth);
      if (record.status !== 'fetched' || !html) continue;
      fetchedHere += 1;
      sitePagesFetched += 1;
      const extracted = processPage(html, record);

      for (const link of extracted.links) {
        const social = detectSocialUrl(link.url);
        if (social) addSocial(link.url, social.platform);
      }
      if (item.depth >= maxDepth) continue;

      for (const link of extracted.links) {
        if (detectSocialUrl(link.url)) continue;
        if (hostOf(link.url) !== host) continue;
        let pathname = '';
        try {
          pathname = new URL(link.url).pathname;
        } catch {
          continue;
        }
        if (ASSET_RE.test(pathname)) continue;
        const key = normalizeUrlKey(link.url);
        if (seen.has(key) || enqueued.has(key)) continue;
        const score = internalLinkScore(link.url, link.text);
        if (score <= 0) continue;
        enqueued.add(key);
        queue.push({ url: link.url, depth: item.depth + 1, score });
      }
    }
    if (queue.length > 0 && fetchedHere >= maxSitePages) {
      truncatedSite = true;
      notes.push(`توقّف فحص الموقع عند الحد (${maxSitePages} صفحة) وبقيت ${queue.length} صفحة داخلية لم تُفحص.`);
    }
  };

  const crawlSocial = async (): Promise<void> => {
    while (socialQueue.length > 0 && socialFetched < maxSocialPages) {
      if (timeLeft() <= 0) {
        deadlineHit = true;
        truncatedSocial = true;
        notes.push('انتهى الوقت قبل فحص كل صفحات التواصل الاجتماعي.');
        break;
      }
      const item = socialQueue.shift()!;
      const { record, html } = await fetchPage(item.url, 'social', 0, item.platform);
      socialFetched += 1;
      if (record.status !== 'fetched' || !html) continue;
      const extracted = processPage(html, record);
      const value = normalizeSocialUrl(item.url);
      allHits.push({
        channel: 'social',
        value,
        normalizedValue: value,
        label: PLATFORM_LABELS[item.platform] ?? item.platform,
        platform: item.platform,
        sourceKind: 'social',
        sourceUrl: record.finalUrl ?? record.url,
        pageTitle: extracted.title || (typeof record.title === 'string' ? record.title : undefined),
        evidenceText: `صفحة عامة على ${PLATFORM_LABELS[item.platform] ?? item.platform}${
          extracted.description ? `: ${extracted.description.slice(0, 160)}` : ''
        }`.slice(0, 250),
        confidence: 78,
      });
    }
    if (socialQueue.length > 0 && socialFetched >= maxSocialPages) {
      truncatedSocial = true;
      notes.push(`بقيت ${socialQueue.length} صفحة تواصل اجتماعي لم تُفتح (حد الصفحات).`);
    }
  };

  const runSearch = async (): Promise<void> => {
    if (!provider || maxSearchQueries <= 0) {
      notes.push('لم يُجرَ بحث ويب خارجي (لا يوجد مزود بحث مُهيأ).');
      return;
    }
    const queries = buildSearchQueries(org, maxSearchQueries);
    for (const query of queries) {
      if (timeLeft() <= 0) {
        deadlineHit = true;
        notes.push('انتهى الوقت قبل تنفيذ كل استعلامات البحث.');
        break;
      }
      const queryIndex = queriesOut.length;
      const record: SearchQueryRecord = {
        query,
        provider: provider.name,
        results: 0,
        relevant: 0,
        opened: 0,
        skippedIrrelevant: 0,
      };
      queriesOut.push(record);
      let results: SearchResultItem[] = [];
      try {
        results = await provider.search(query);
      } catch (error) {
        record.error = error instanceof Error ? error.message.slice(0, 120) : 'search_failed';
        notes.push(`فشل البحث عن «${query}»: ${record.error}`);
        // مزود DuckDuckGo الاحتياطي يحجب الطلبات الآلية؛ لا فائدة من تكرار بقية الاستعلامات.
        if (provider.name === 'duckduckgo_lite' && /DDG_(?:BLOCKED|HTTP_403|HTTP_429)/.test(record.error)) {
          notes.push('مزود البحث المجاني الاحتياطي (DuckDuckGo) حجب الطلبات؛ أضف مفتاح مزود بحث (مثل Serper) لتفعيل البحث الخارجي.');
          break;
        }
        continue;
      }
      record.results = results.length;
      for (const item of results.slice(0, 10)) {
        if (!item.url || !/^https?:\/\//i.test(item.url)) continue;
        if (!isRelevantSearchResult(org.name, item, { governorate: org.governorate, district: org.district })) {
          record.skippedIrrelevant += 1;
          continue;
        }
        record.relevant += 1;
        const social = detectSocialUrl(item.url);
        if (social) {
          addSocial(item.url, social.platform);
          const value = normalizeSocialUrl(item.url);
          allHits.push({
            channel: 'social',
            value,
            normalizedValue: value,
            label: PLATFORM_LABELS[social.platform] ?? social.platform,
            platform: social.platform,
            sourceKind: 'search_result',
            sourceUrl: item.url,
            pageTitle: item.title,
            evidenceText: `ظهر في نتائج البحث: ${item.title} ${item.snippet}`.trim().slice(0, 250),
            confidence: 65,
          });
          continue;
        }
        const host = hostOf(item.url);
        if (!host || SEARCH_ENGINE_HOSTS.test(host)) continue;
        let pathname = '';
        try {
          pathname = new URL(item.url).pathname;
        } catch {
          continue;
        }
        if (ASSET_RE.test(pathname)) continue;
        // مرشح للموقع الرسمي: لا يُعتمد إلا بعد فتح صفحته والتأكد من أنها تحمل اسم المؤسسة كاملًا.
        if (!website && !candidateBox.current && !DIRECTORY_HOSTS.test(host)) {
          candidateBox.current = { url: item.url, title: item.title, snippet: item.snippet };
          continue;
        }
        // نفتح من نتائج البحث صفحات الموقع الرسمي للمؤسسة فقط (مثل صفحة تواصل داخلية)،
        // ولا نفتح صفحات أدلة أو مواقع مدارس أخرى.
        if (website && hostOf(item.url) === hostOf(website)) {
          resultQueue.push({ url: item.url, title: item.title, queryIndex });
        }
      }
      if (provider.name === 'duckduckgo_lite') await wait(800);
    }
  };

  const crawlResultPages = async (): Promise<void> => {
    let opened = 0;
    const openedKeys = new Set<string>();
    for (const item of resultQueue) {
      if (opened >= maxSearchResultPages) {
        notes.push(`بقيت ${resultQueue.length - opened} صفحة من نتائج البحث لم تُفتح (حد الصفحات).`);
        break;
      }
      if (timeLeft() <= 0) {
        deadlineHit = true;
        notes.push('انتهى الوقت قبل فحص كل صفحات نتائج البحث.');
        break;
      }
      const key = normalizeUrlKey(item.url);
      if (openedKeys.has(key) || seen.has(key)) continue;
      openedKeys.add(key);
      const { record, html } = await fetchPage(item.url, 'search_result', 1);
      opened += 1;
      resultPagesFetched += 1;
      const qr = queriesOut[item.queryIndex];
      if (qr) qr.opened += 1;
      if (record.status !== 'fetched' || !html) continue;
      const extracted = processPage(html, record);
      for (const link of extracted.links) {
        const social = detectSocialUrl(link.url);
        if (social) addSocial(link.url, social.platform);
      }
    }
    if (resultQueue.length > opened && opened >= maxSearchResultPages) {
      // الملاحظة أُضيفت أعلاه
    }
  };

  // ----------------------------- التنفيذ -----------------------------
  if (website) {
    websiteCrawled = true;
    await crawlSite(website, maxPages);
  } else {
    notes.push('لا يوجد موقع إلكتروني مسجل؛ الاعتماد على البحث للعثور على الموقع والحسابات.');
  }
  await runSearch();
  const candidate = candidateBox.current;
  if (!website && candidate) {
    const { record, html } = await fetchPage(candidate.url, 'search_result', 1);
    let confirmed = false;
    if (record.status === 'fetched' && html) {
      const text = normalizeArabicLoose(htmlToText(html));
      const full = normalizeArabicLoose(org.name);
      confirmed = full.length >= 4 && text.includes(full);
    }
    if (confirmed) {
      const foundUrl: string = candidate.url;
      website = foundUrl;
      websiteFromSearch = true;
      allHits.push({
        channel: 'website',
        value: foundUrl,
        normalizedValue: normalizeUrlKey(foundUrl),
        label: 'الموقع الإلكتروني (من نتائج البحث)',
        sourceKind: 'search_result',
        sourceUrl: foundUrl,
        pageTitle: candidate.title,
        evidenceText: `نتيجة بحث: ${candidate.title} — ${candidate.snippet}`.slice(0, 250),
        confidence: 72,
      });
    } else {
      // المرشح ليس موقع المؤسسة؛ لا يُحسب ضمن المصادر المفحوصة.
      const idx = records.indexOf(record);
      if (idx >= 0) records.splice(idx, 1);
      notes.push(
        `رُفض موقع مرشح من نتائج البحث (${hostOf(candidate.url)}) لأن صفحته لا تحمل اسم المؤسسة.`,
      );
    }
  }
  if (website && !websiteCrawled) {
    websiteCrawled = true;
    await crawlSite(website, maxPages);
  }
  await crawlSocial();
  await crawlResultPages();
  await crawlSocial();

  // ----------------------------- التجميع -----------------------------
  const merged = mergeHits(allHits);
  const fetchedRecords = records.filter((r) => r.status === 'fetched');
  const fetchedPages = fetchedRecords.length;
  const failedRecords = records.filter((r) => r.status !== 'fetched');
  const homepageFetched = fetchedRecords.filter((r) => r.kind === 'homepage' || r.kind === 'official_website').length;
  const internalFetched = fetchedRecords.filter((r) => r.kind === 'internal_page').length;
  const socialFetchedPages = fetchedRecords.filter((r) => r.kind === 'social').length;
  const searchResultFetched = fetchedRecords.filter((r) => r.kind === 'search_result').length;
  const totalHints = fetchedRecords.reduce((sum, r) => sum + r.contactHints, 0);

  const contactHits = merged.filter((h) => CONTACT_CHANNELS.includes(h.channel));
  const whatsappHits = merged.filter((h) => h.channel === 'whatsapp');
  const phoneHits = merged.filter((h) => h.channel === 'phone');
  const emailHits = merged.filter((h) => h.channel === 'email');
  const addressHits = merged.filter((h) => h.channel === 'address');
  const socialHits = merged.filter((h) => h.channel === 'social');
  const websiteHits = merged.filter((h) => h.channel === 'website');
  const verifiedContacts = contactHits.filter((h) => statusForHit(h) === 'official_verified').length;

  const hasUnfinishedWork =
    resultQueue.length > resultPagesFetched || socialQueue.length > 0 || truncatedSite || truncatedSocial;

  let status: RunStatus;
  if (records.length === 0) {
    status = 'unreachable';
  } else if (fetchedPages === 0) {
    status = 'unreachable';
  } else if (contactHits.length === 0 && totalHints > 0) {
    status = 'extract_failed';
  } else if (deadlineHit || failedRecords.length > 0 || hasUnfinishedWork) {
    status = 'partial';
  } else {
    status = 'completed';
  }

  let contactsStatus: ContactsStatus;
  if (status === 'unreachable') {
    contactsStatus = records.length === 0 ? 'not_completed' : 'unreachable';
  } else if (status === 'extract_failed') {
    contactsStatus = 'extract_failed';
  } else if (contactHits.length === 0) {
    contactsStatus = 'none_found';
  } else if (verifiedContacts > 0) {
    contactsStatus = 'verified_official';
  } else if (whatsappHits.length > 0) {
    contactsStatus = 'whatsapp_declared';
  } else {
    // معلومة من مصدر واحد فقط (وإن كانت من الموقع الرسمي) → تحتاج تأكيدًا.
    contactsStatus = 'single_source';
  }

  const stats: ResearchStats = {
    sourcesAttempted: records.length,
    sourcesFetched: fetchedPages,
    sourcesFailed: failedRecords.length,
    homepageFetched,
    internalPagesFetched: internalFetched,
    socialPagesFetched: socialFetchedPages,
    searchResultPagesFetched: searchResultFetched,
    searchQueries: queriesOut.length,
    searchResultsSeen: queriesOut.reduce((s, q) => s + q.results, 0),
    searchResultsIrrelevant: queriesOut.reduce((s, q) => s + q.skippedIrrelevant, 0),
    phonesFound: phoneHits.length,
    whatsappFound: whatsappHits.length,
    emailsFound: emailHits.length,
    addressesFound: addressHits.length,
    socialFound: socialHits.length,
    websitesFound: websiteHits.length,
    contactHints: totalHints,
    verifiedContacts,
    renderedPages,
  };

  const summaryParts: string[] = [];
  if (fetchedPages > 0) {
    summaryParts.push(
      `فُتح ${fetchedPages} صفحة: الموقع ${homepageFetched + internalFetched} (منها ${internalFetched} صفحة داخلية)، السوشيال ${socialFetchedPages}، نتائج البحث ${searchResultFetched}.`,
    );
  } else if (records.length > 0) {
    summaryParts.push(`جُرّب ${records.length} مصدرًا وتعذر فتح أي منها (${failedRecords.length} فشل).`);
  }
  if (queriesOut.length > 0) {
    summaryParts.push(`نُفّذ ${queriesOut.length} استعلام بحث (${stats.searchResultsSeen} نتيجة، استُبعد ${stats.searchResultsIrrelevant} نتيجة غير مطابقة للاسم).`);
  }
  if (contactHits.length > 0) {
    summaryParts.push(
      `وُجدت ${contactHits.length} معلومة تواصل: واتساب ${stats.whatsappFound}، هاتف ${stats.phonesFound}، بريد ${stats.emailsFound}، عنوان ${stats.addressesFound} (المؤكد من مصدرين: ${verifiedContacts}).`,
    );
  } else if (status === 'extract_failed') {
    summaryParts.push('الصفحات المفتوحة تحتوي مؤشرات على بيانات تواصل لكن المستخرج لم يجد أرقامًا أو بريدًا صالحًا؛ هذه حالة فشل استخراج وليست دليلًا على عدم وجودها.');
  } else if (status === 'unreachable') {
    summaryParts.push('تعذر الوصول إلى أي مصدر للمؤسسة؛ لم تكتمل عملية البحث.');
  } else {
    summaryParts.push('فُحصت المصادر المتاحة ولم يُعثر على رقم أو بريد أو عنوان.');
  }

  return {
    status,
    contactsStatus,
    summary: summaryParts.join(' ').slice(0, 900),
    hits: merged,
    sources: records,
    queries: queriesOut,
    notes: Array.from(new Set(notes)).slice(0, 12),
    website,
    stats,
    provider: provider?.name ?? null,
    startedAt,
    finishedAt: new Date(now()).toISOString(),
  };
}

export { parseRobots, isAllowedByRobots };
