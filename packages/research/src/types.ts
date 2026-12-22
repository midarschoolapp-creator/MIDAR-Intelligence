/**
 * عقود محرك البحث والتحقيق في بيانات التواصل.
 * كل معلومة تُربط بالصفحة التي وُجدت فيها والنص الدليل.
 */

export const SOURCE_KINDS = [
  'homepage',
  'internal_page',
  'official_website',
  'search_result',
  'social',
  'directory',
  'maps',
] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export const FETCH_STATUSES = [
  'fetched',
  'not_found',
  'http_error',
  'timeout',
  'network_error',
  'robots_disallowed',
  'not_html',
] as const;
export type FetchStatus = (typeof FETCH_STATUSES)[number];

export const EVIDENCE_CHANNELS = ['phone', 'whatsapp', 'email', 'address', 'website', 'social', 'other'] as const;
export type EvidenceChannel = (typeof EVIDENCE_CHANNELS)[number];

export const EVIDENCE_STATUSES = ['official_verified', 'single_source', 'declared_whatsapp'] as const;
export type EvidenceStatus = (typeof EVIDENCE_STATUSES)[number];

export const RUN_STATUSES = ['completed', 'partial', 'extract_failed', 'unreachable', 'failed'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export const CONTACTS_STATUSES = [
  'verified_official',
  'single_source',
  'whatsapp_declared',
  'phone_only',
  'none_found',
  'extract_failed',
  'unreachable',
  'not_completed',
] as const;
export type ContactsStatus = (typeof CONTACTS_STATUSES)[number];

export interface OrgResearchInput {
  id: string;
  name: string;
  website?: string | null;
  governorate?: string | null;
  district?: string | null;
}

export interface ContactHit {
  channel: EvidenceChannel;
  /** القيمة المعروضة */
  value: string;
  /** القيمة الموحّدة للمقارنة ومنع التكرار */
  normalizedValue: string;
  label?: string;
  platform?: string;
  sourceKind: SourceKind;
  sourceUrl: string;
  pageTitle?: string;
  evidenceText: string;
  confidence: number;
  /** تُحسب عند دمج الأدلة: مصدران مستقلان يتفقان = official_verified. */
  status?: EvidenceStatus;
  /** عدد الروابط المختلفة التي وردت فيها المعلومة. */
  timesSeen?: number;
}

export interface PageRecord {
  url: string;
  finalUrl?: string;
  normalizedUrl: string;
  kind: SourceKind;
  platform?: string;
  status: FetchStatus;
  httpStatus?: number | null;
  title?: string | null;
  depth: number;
  contactHints: number;
  error?: string;
  /** فُتحت الصفحة بمتصفح (JavaScript) بدل الجلب الثابت */
  rendered?: boolean;
}

export interface SearchResultItem {
  url: string;
  title: string;
  snippet: string;
}

export interface SearchProvider {
  name: string;
  search(query: string): Promise<SearchResultItem[]>;
}

export interface SearchQueryRecord {
  query: string;
  provider: string;
  results: number;
  relevant: number;
  opened: number;
  skippedIrrelevant: number;
  error?: string;
}

export interface ResearchStats {
  sourcesAttempted: number;
  sourcesFetched: number;
  sourcesFailed: number;
  homepageFetched: number;
  internalPagesFetched: number;
  socialPagesFetched: number;
  searchResultPagesFetched: number;
  searchQueries: number;
  searchResultsSeen: number;
  searchResultsIrrelevant: number;
  phonesFound: number;
  whatsappFound: number;
  emailsFound: number;
  addressesFound: number;
  socialFound: number;
  websitesFound: number;
  contactHints: number;
  /** هل وُجدت معلومة تواصل مؤكدة من أكثر من مصدر؟ */
  verifiedContacts: number;
  /** عدد الصفحات التي فُتحت بمتصفح (JavaScript) بعد فشل القراءة الثابتة */
  renderedPages: number;
}

export interface InvestigateResult {
  status: RunStatus;
  contactsStatus: ContactsStatus;
  summary: string;
  hits: ContactHit[];
  sources: PageRecord[];
  queries: SearchQueryRecord[];
  notes: string[];
  website: string | null;
  stats: ResearchStats;
  provider: string | null;
  startedAt: string;
  finishedAt: string;
}
