/**
 * محول Wikidata: استعلام SPARQL عن مؤسسات التعليم العالي في اليمن.
 * البيانات تحت CC0. لا نستنتج المحافظة إن لم تكن مسجلة؛ نتركها فارغة.
 */

import type { DiscoveryQuery, DiscoveryResult, RawRecord, SourceAdapter } from '../types';
import { canonicalGovernorate, mapOrgType } from '../normalize';
import { USER_AGENT } from '../policy';

const SPARQL_ENDPOINT = 'https://query.wikidata.org/sparql';

const SPARQL_QUERY = `
SELECT ?item ?itemLabel ?itemLabelEn ?coord ?website
       (GROUP_CONCAT(DISTINCT ?type; separator="|") AS ?types)
       (GROUP_CONCAT(DISTINCT ?govLabel; separator="|") AS ?govs)
WHERE {
  ?item wdt:P31/wdt:P279* ?type .
  VALUES ?type { wd:Q3918 wd:Q38723 wd:Q189004 }
  ?item wdt:P17 wd:Q805 .
  OPTIONAL { ?item wdt:P625 ?coord }
  OPTIONAL { ?item wdt:P856 ?website }
  OPTIONAL { ?item wdt:P131 ?gov . ?gov rdfs:label ?govLabel FILTER(lang(?govLabel) = "ar") }
  OPTIONAL { ?item rdfs:label ?itemLabelEn FILTER(lang(?itemLabelEn) = "en") }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "ar,en". }
}
GROUP BY ?item ?itemLabel ?itemLabelEn ?coord ?website
LIMIT 400
`.trim();

/** معرّفات أنواع Wikidata المستخدمة في الاستعلام. */
const TYPE_QIDS: Record<string, string> = {
  Q3918: 'university',
  Q38723: 'institute',
  Q189004: 'institute',
};

export interface SparqlBinding {
  item?: { value?: string };
  itemLabel?: { value?: string };
  itemLabelEn?: { value?: string };
  coord?: { value?: string };
  website?: { value?: string };
  types?: { value?: string };
  govs?: { value?: string };
}

export interface SparqlResponse {
  results?: { bindings?: SparqlBinding[] };
}

/** تحويل نتيجة استعلام Wikidata إلى سجلات خام. */
export function mapWikidataBindings(
  bindings: SparqlBinding[],
  query: DiscoveryQuery,
  fetchedAt: string,
): DiscoveryResult {
  const wantedGov = query.governorate ? canonicalGovernorate(query.governorate) ?? query.governorate : null;
  const districtFilter = query.district?.trim().toLowerCase() ?? null;
  const typeFilter = query.orgTypes && query.orgTypes.length > 0 ? new Set(query.orgTypes) : null;
  const limit = Math.min(Math.max(query.limit ?? 50, 1), 200);
  const seenItems = new Set<string>();

  let seen = 0;
  const records: RawRecord[] = [];

  for (const b of bindings) {
    const qid = b.item?.value?.split('/').pop();
    if (!qid || seenItems.has(qid)) continue;
    seenItems.add(qid);

    const name = b.itemLabel?.value?.trim() || b.itemLabelEn?.value?.trim();
    if (!name || /^Q\d+$/.test(name)) continue;

    const types = (b.types?.value ?? '').split('|').filter(Boolean);
    const govLabels = (b.govs?.value ?? '').split('|').filter(Boolean);
    const govSource = govLabels.find((g) => canonicalGovernorate(g)) ?? null;
    const governorate = govSource ? canonicalGovernorate(govSource) ?? undefined : undefined;
    const district = govLabels.find((g) => !canonicalGovernorate(g)) ?? undefined;

    if (wantedGov && governorate !== wantedGov) continue;
    if (districtFilter) {
      if (!district || !district.toLowerCase().includes(districtFilter)) continue;
    }

    const typeLabels = types.map((t) => {
      const qid = /Q\d+/.exec(t)?.[0];
      return (qid ? TYPE_QIDS[qid] : undefined) ?? t;
    });
    const type = typeLabels.some((t) => t === 'university' || t.includes('جامعة') || /university/i.test(t))
      ? 'university'
      : mapOrgType(typeLabels[0]);
    if (typeFilter && !typeFilter.has(type)) continue;

    let latitude: number | undefined;
    let longitude: number | undefined;
    const m = /Point\(([-\d.]+)\s+([-\d.]+)\)/.exec(b.coord?.value ?? '');
    if (m) {
      longitude = Number(m[1]);
      latitude = Number(m[2]);
    }

    seen += 1;
    if (records.length >= limit) continue;

    records.push({
      externalId: qid,
      name,
      type,
      governorate,
      district,
      latitude: Number.isFinite(latitude) ? latitude : undefined,
      longitude: Number.isFinite(longitude) ? longitude : undefined,
      website: b.website?.value,
      rawUrl: `https://www.wikidata.org/wiki/${qid}`,
      fetchedAt,
    });
  }

  const notes: string[] = [];
  if (wantedGov) notes.push(`المحافظة المطلوبة: ${wantedGov}.`);
  notes.push('يشمل فقط المؤسسات المسجلة في Wikidata، وغالبًا بلا أرقام تواصل.');

  return { records, seen, note: notes.join(' ') };
}

async function fetchBindings(fetchImpl: typeof fetch): Promise<SparqlBinding[]> {
  const url = `${SPARQL_ENDPOINT}?format=json&query=${encodeURIComponent(SPARQL_QUERY)}`;
  const res = await fetchImpl(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/sparql-results+json' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`WIKIDATA_FAILED: ${res.status}`);
  const json = (await res.json()) as SparqlResponse;
  return json.results?.bindings ?? [];
}

export function createWikidataAdapter(deps: { fetchImpl?: typeof fetch } = {}): SourceAdapter {
  const fetchImpl = deps.fetchImpl ?? fetch;
  return {
    id: 'wikidata_education',
    name: 'Wikidata — مؤسسات التعليم العالي في اليمن (SPARQL)',
    sector: 'education',
    access: 'api',
    termsUrl: 'https://www.wikidata.org/wiki/Wikidata:Licensing',
    capabilities: ['list'],
    async discover(query: DiscoveryQuery): Promise<DiscoveryResult> {
      const bindings = await fetchBindings(fetchImpl);
      return mapWikidataBindings(bindings, query, new Date().toISOString());
    },
  };
}
