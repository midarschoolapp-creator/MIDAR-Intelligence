/**
 * استيراد يدوي من ملف CSV أو Excel (XLSX) يرفعه المستخدم.
 * لا يتحقق من صحة البيانات؛ القيم تُسجَّل كما في الملف مع مصدرها وتاريخ رفعها.
 */

import { unzipSync, strFromU8 } from 'fflate';
import type { DiscoveryQuery, DiscoveryResult, RawRecord, SourceAdapter } from '../types';
import {
  canonicalGovernorate,
  mapOrgType,
  normalizeArabic,
  normalizeEmail,
  normalizePhone,
  normalizeWebsite,
  stableHash,
} from '../normalize';

function decodeXml(s: string): string {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** تحليل CSV/TSV مع دعم علامات التنصيص والأسطر الجديدة داخل الحقول. */
export function parseCsv(text: string, delimiter?: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  let delim = delimiter;
  if (!delim) {
    const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
    const counts: Array<[string, number]> = [
      [',', (firstLine.match(/,/g) ?? []).length],
      [';', (firstLine.match(/;/g) ?? []).length],
      ['\t', (firstLine.match(/\t/g) ?? []).length],
    ];
    counts.sort((a, b) => b[1] - a[1]);
    delim = counts[0][1] > 0 ? counts[0][0] : ',';
  }

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i += 1;
      row.push(field);
      field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

/** قراءة أول ورقة من ملف XLSX معتمدًا على fflate فقط (بدون مكتبات ثقيلة). */
export function parseXlsx(bytes: Uint8Array): string[][] {
  const files = unzipSync(bytes);
  const read = (name: string): string | null => {
    const f = files[name];
    return f ? strFromU8(f) : null;
  };

  const sharedXml = read('xl/sharedStrings.xml');
  const shared: string[] = [];
  if (sharedXml) {
    for (const si of sharedXml.match(/<si>([\s\S]*?)<\/si>/g) ?? []) {
      const texts = Array.from(si.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)).map((m) => decodeXml(m[1]));
      shared.push(texts.join(''));
    }
  }

  let sheetPath = 'xl/worksheets/sheet1.xml';
  const wb = read('xl/workbook.xml');
  const rels = read('xl/_rels/workbook.xml.rels');
  if (wb && rels) {
    const sheetMatch = /<sheet\b[^>]*r:id="([^"]+)"/.exec(wb);
    if (sheetMatch) {
      const rel = Array.from(rels.matchAll(/<Relationship\b([^>]*)\/?>/g)).find((m) =>
        m[1].includes(`Id="${sheetMatch[1]}"`),
      );
      const target = rel ? /Target="([^"]+)"/.exec(rel[1])?.[1] : undefined;
      if (target) {
        const cleaned = target.replace(/^\/+/, '');
        sheetPath = cleaned.startsWith('xl/') ? cleaned : `xl/${cleaned}`;
      }
    }
  }

  const sheetXml = read(sheetPath);
  if (!sheetXml) throw new Error('XLSX_SHEET_NOT_FOUND');

  const rows: string[][] = [];
  for (const rowMatch of sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cellMatch[1];
      const body = cellMatch[2];
      const ref = /\br="([A-Z]+)\d+"/.exec(attrs)?.[1];
      const colIdx = ref ? [...ref].reduce((acc, ch) => acc * 26 + (ch.charCodeAt(0) - 64), 0) - 1 : cells.length;
      const type = /\bt="([^"]+)"/.exec(attrs)?.[1];
      let value = '';
      if (type === 's') {
        const idx = /<v>(\d+)<\/v>/.exec(body)?.[1];
        value = idx !== undefined ? shared[Number(idx)] ?? '' : '';
      } else if (type === 'inlineStr') {
        value = Array.from(body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g))
          .map((m) => decodeXml(m[1]))
          .join('');
      } else {
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
        value = v !== undefined ? decodeXml(v) : '';
      }
      cells[colIdx] = value;
    }
    if (cells.some((c) => (c ?? '').trim() !== '')) rows.push(Array.from(cells, (c) => c ?? ''));
  }
  return rows;
}

type FieldKey =
  | 'name'
  | 'governorate'
  | 'district'
  | 'type'
  | 'address'
  | 'latitude'
  | 'longitude'
  | 'phone'
  | 'email'
  | 'website'
  | 'externalId';

const HEADER_ALIASES: Record<string, FieldKey> = {
  name: 'name',
  'اسم المؤسسة': 'name',
  'اسم المنشأة': 'name',
  'اسم': 'name',
  'الاسم': 'name',
  'المؤسسة': 'name',
  organization: 'name',
  governorate: 'governorate',
  governorate_ar: 'governorate',
  محافظة: 'governorate',
  المحافظة: 'governorate',
  district: 'district',
  مديرية: 'district',
  المديرية: 'district',
  type: 'type',
  'نوع المؤسسة': 'type',
  'النوع': 'type',
  'نوع': 'type',
  address: 'address',
  'العنوان': 'address',
  'عنوان': 'address',
  latitude: 'latitude',
  lat: 'latitude',
  'خط العرض': 'latitude',
  longitude: 'longitude',
  lng: 'longitude',
  lon: 'longitude',
  'خط الطول': 'longitude',
  phone: 'phone',
  'هاتف': 'phone',
  'الهاتف': 'phone',
  'جوال': 'phone',
  'رقم الهاتف': 'phone',
  email: 'email',
  'بريد': 'email',
  'البريد': 'email',
  'البريد الإلكتروني': 'email',
  website: 'website',
  'موقع': 'website',
  'الموقع': 'website',
  'الموقع الإلكتروني': 'website',
  externalid: 'externalId',
  'external_id': 'externalId',
  'المعرف': 'externalId',
  'الرقم المرجعي': 'externalId',
};

function headerKey(raw: string): FieldKey | null {
  const trimmed = raw.trim();
  const direct = HEADER_ALIASES[trimmed] ?? HEADER_ALIASES[trimmed.toLowerCase()];
  if (direct) return direct;
  const norm = normalizeArabic(trimmed);
  for (const [alias, key] of Object.entries(HEADER_ALIASES)) {
    if (normalizeArabic(alias) === norm) return key;
  }
  return null;
}

/** تحويل صفوف الجدول إلى سجلات خام. الصف الأول رؤوس أعمدة. */
export function rowsToRawRecords(
  rows: string[][],
  fetchedAt: string,
): { records: RawRecord[]; skippedNoName: number; columns: string[] } {
  if (rows.length < 2) return { records: [], skippedNoName: 0, columns: [] };
  const header = rows[0].map((h) => headerKey(h));
  const columns = header.filter((h): h is FieldKey => Boolean(h));
  const records: RawRecord[] = [];
  let skippedNoName = 0;

  for (const row of rows.slice(1)) {
    const get = (key: FieldKey): string | undefined => {
      const idx = header.indexOf(key);
      const v = idx >= 0 ? (row[idx] ?? '').trim() : '';
      return v ? v : undefined;
    };

    const name = get('name');
    if (!name) {
      skippedNoName += 1;
      continue;
    }
    const governorateRaw = get('governorate');
    const governorate = canonicalGovernorate(governorateRaw) ?? governorateRaw;
    const latRaw = get('latitude');
    const lonRaw = get('longitude');
    const lat = latRaw && Number.isFinite(Number(latRaw)) ? Number(latRaw) : undefined;
    const lon = lonRaw && Number.isFinite(Number(lonRaw)) ? Number(lonRaw) : undefined;
    const phoneRaw = get('phone');
    const emailRaw = get('email');
    const websiteRaw = get('website');
    const district = get('district');

    const externalId =
      get('externalId') ?? `manual-${stableHash(`${name}|${governorate ?? ''}|${district ?? ''}`)}`;

    records.push({
      externalId,
      name,
      type: mapOrgType(get('type') ?? undefined),
      governorate,
      district,
      address: get('address'),
      latitude: lat,
      longitude: lon,
      phone: phoneRaw ? normalizePhone(phoneRaw) : undefined,
      email: emailRaw ? normalizeEmail(emailRaw) ?? undefined : undefined,
      website: websiteRaw ? normalizeWebsite(websiteRaw) ?? undefined : undefined,
      fetchedAt,
    });
  }

  return { records, skippedNoName, columns };
}

/** قراءة ملف يدوي (CSV/TSV/XLSX) إلى سجلات خام. */
export function parseManualFile(
  filename: string,
  bytes: Uint8Array,
  fetchedAt: string = new Date().toISOString(),
): { records: RawRecord[]; skippedNoName: number; columns: string[] } {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.xlsx')) {
    return rowsToRawRecords(parseXlsx(bytes), fetchedAt);
  }
  if (lower.endsWith('.xls')) {
    throw new Error('XLS_UNSUPPORTED: احفظ الملف بصيغة XLSX أو CSV.');
  }
  const text = new TextDecoder('utf-8').decode(bytes);
  return rowsToRawRecords(parseCsv(text), fetchedAt);
}

/** محول استيراد يدوي يعتمد على سجلات حُمّلت مسبقًا (من الرفع في الواجهة). */
export function createManualAdapter(records: RawRecord[] = []): SourceAdapter {
  return {
    id: 'manual_csv_import',
    name: 'استيراد يدوي — ملف CSV أو Excel',
    sector: 'education',
    access: 'manual_import',
    capabilities: ['list'],
    async discover(query: DiscoveryQuery): Promise<DiscoveryResult> {
      const wantedGov = query.governorate ? canonicalGovernorate(query.governorate) ?? query.governorate : null;
      const limit = Math.min(Math.max(query.limit ?? 200, 1), 200);
      const matching = records.filter((r) => !wantedGov || r.governorate === wantedGov);
      return {
        records: matching.slice(0, limit),
        seen: matching.length,
        note: 'استيراد يدوي من ملف رفعه المستخدم.',
      };
    },
  };
}
