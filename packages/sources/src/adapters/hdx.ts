/**
 * محول HOT/OpenStreetMap عبر HDX: ينزّل حزمة GeoJSON الرسمية من HDX ويحوّل كل معلم
 * تعليمي إلى سجل خام. المصدر: https://data.humdata.org/dataset/hotosm_yem_education_facilities
 */

import { unzipSync, strFromU8 } from 'fflate';
import type { DiscoveryQuery, DiscoveryResult, RawRecord, SourceAdapter } from '../types';
import { canonicalGovernorate, mapOsmAmenity } from '../normalize';
import { USER_AGENT } from '../policy';

export const HDX_PACKAGE_ID = 'hotosm_yem_education_facilities';
const CKAN_PACKAGE_URL = `https://data.humdata.org/api/3/action/package_show?id=${HDX_PACKAGE_ID}`;

export interface HdxFeature {
  geometry?: { type?: string; coordinates?: unknown } | null;
  properties?: Record<string, unknown> | null;
}

export interface HdxDeps {
  fetchImpl?: typeof fetch;
  /** يمكن حقن GeoJSON جاهزًا في الاختبارات بدل الشبكة. */
  loadFeatures?: () => Promise<{ features: HdxFeature[]; resourceUrl: string }>;
}

function str(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  return t ? t : undefined;
}

function num(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return undefined;
}

/** استخراج أول نقطة من هندسة GeoJSON (Point أو MultiPoint). */
export function hdxCoordinates(geometry: HdxFeature['geometry']): { lon: number; lat: number } | null {
  if (!geometry || !geometry.coordinates) return null;
  let c: unknown = geometry.coordinates;
  if (geometry.type === 'MultiPoint' && Array.isArray(c) && Array.isArray(c[0])) c = c[0];
  if (Array.isArray(c) && c.length >= 2) {
    const lon = num(c[0]);
    const lat = num(c[1]);
    if (lon !== undefined && lat !== undefined) return { lon, lat };
  }
  return null;
}

/** تحويل معالم HDX إلى سجلات خام مع تطبيق فلاتر الاستعلام. */
export function mapHdxFeatures(
  features: HdxFeature[],
  query: DiscoveryQuery,
  fetchedAt: string,
  resolveUrl: (props: Record<string, unknown>) => string | undefined = (p) =>
    p.id ? `https://www.openstreetmap.org/${String(p.id)}` : undefined,
): DiscoveryResult {
  const wantedGov = query.governorate ? canonicalGovernorate(query.governorate) ?? query.governorate : null;
  const districtFilter = query.district?.trim().toLowerCase() ?? null;
  const typeFilter = query.orgTypes && query.orgTypes.length > 0 ? new Set(query.orgTypes) : null;
  const limit = Math.min(Math.max(query.limit ?? 50, 1), 200);

  let seen = 0;
  let unnamed = 0;
  const records: RawRecord[] = [];

  for (const feature of features) {
    const p = feature.properties ?? {};
    const name = str(p.name_ar) ?? str(p.name) ?? str(p.name_en);
    if (!name) {
      unnamed += 1;
      continue;
    }
    const governorate = canonicalGovernorate(str(p.adm1_name)) ?? undefined;
    const district = str(p.adm2_name);
    if (wantedGov && governorate !== wantedGov) continue;
    if (districtFilter) {
      if (!district || !district.toLowerCase().includes(districtFilter)) continue;
    }
    const type = mapOsmAmenity(str(p.amenity), name);
    if (typeFilter && !typeFilter.has(type)) continue;

    seen += 1;
    if (records.length >= limit) continue;

    const coords = hdxCoordinates(feature.geometry);
    records.push({
      externalId: str(p.id) ?? undefined,
      name,
      type,
      governorate,
      district: district ?? undefined,
      address: str(p.addr_full) ?? str(p.addr_city) ?? undefined,
      latitude: coords?.lat,
      longitude: coords?.lon,
      rawUrl: resolveUrl(p),
      fetchedAt,
    });
  }

  const notes: string[] = [];
  if (unnamed > 0) notes.push(`استُبعد ${unnamed} معلمًا بلا اسم.`);
  if (wantedGov) notes.push(`المحافظة المطلوبة: ${wantedGov}.`);
  notes.push('التغطية تعكس ما سجّله متطوعو OpenStreetMap فقط، وليست حصرًا للمؤسسات.');

  return { records, seen, note: notes.join(' ') };
}

async function loadHdxFeatures(fetchImpl: typeof fetch = fetch): Promise<{ features: HdxFeature[]; resourceUrl: string }> {
  const metaRes = await fetchImpl(CKAN_PACKAGE_URL, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(25_000),
  });
  if (!metaRes.ok) throw new Error(`HDX_METADATA_FAILED: ${metaRes.status}`);
  const meta = (await metaRes.json()) as { result?: { resources?: Array<{ format?: string; url?: string; name?: string }> } };
  const resources = meta.result?.resources ?? [];
  const geojsonZip = resources.find(
    (r) => (r.format ?? '').toLowerCase() === 'geojson' && /\.zip($|\?)/i.test(r.url ?? ''),
  );
  if (!geojsonZip?.url) throw new Error('HDX_GEOJSON_RESOURCE_NOT_FOUND');

  const zipRes = await fetchImpl(geojsonZip.url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(45_000),
  });
  if (!zipRes.ok) throw new Error(`HDX_DOWNLOAD_FAILED: ${zipRes.status}`);
  const zipBytes = new Uint8Array(await zipRes.arrayBuffer());
  const files = unzipSync(zipBytes);
  const geojsonName = Object.keys(files).find((k) => k.toLowerCase().endsWith('.geojson'));
  if (!geojsonName) throw new Error('HDX_GEOJSON_MISSING_IN_ZIP');
  const parsed = JSON.parse(strFromU8(files[geojsonName])) as { features?: HdxFeature[] };
  return { features: parsed.features ?? [], resourceUrl: geojsonZip.url };
}

export function createHdxAdapter(deps: HdxDeps = {}): SourceAdapter {
  const fetchImpl = deps.fetchImpl ?? fetch;
  return {
    id: 'hdx_osm_education',
    name: 'المرافق التعليمية في اليمن — HOT/OpenStreetMap على HDX',
    sector: 'education',
    access: 'api',
    termsUrl: 'https://data.humdata.org/dataset/hotosm_yem_education_facilities',
    capabilities: ['list', 'details'],
    async discover(query: DiscoveryQuery): Promise<DiscoveryResult> {
      const fetchedAt = new Date().toISOString();
      const { features, resourceUrl } = deps.loadFeatures ? await deps.loadFeatures() : await loadHdxFeatures(fetchImpl);
      const result = mapHdxFeatures(features, query, fetchedAt, (p) =>
        p.id ? `https://www.openstreetmap.org/${String(p.id)}` : resourceUrl,
      );
      return { ...result, note: `${result.note} مصدر الملف: ${resourceUrl}` };
    },
  };
}
