import test from 'node:test';
import assert from 'node:assert/strict';
import { strToU8, zipSync } from 'fflate';
import {
  canonicalGovernorate,
  decideMatch,
  isAllowedByRobots,
  mapHdxFeatures,
  mapOrgType,
  mapWikidataBindings,
  normalizeName,
  normalizePhone,
  parseCsv,
  parseManualFile,
  parseRobots,
  rowsToRawRecords,
  valuesAgree,
} from './index';

test('normalizeName يوحّد الكتابة العربية وبادئات مدرسة/ال', () => {
  assert.equal(normalizeName('مدرسة النور'), normalizeName('مدرسه نور'));
  assert.equal(normalizeName('مدرسة  النور '), 'نور');
});

test('canonicalGovernorate يعرف الأسماء العربية والإنجليزية', () => {
  assert.equal(canonicalGovernorate("Sana'a City"), 'أمانة العاصمة');
  assert.equal(canonicalGovernorate('محافظة عدن'), 'عدن');
  assert.equal(canonicalGovernorate('Al Hodeidah'), 'الحديدة');
  assert.equal(canonicalGovernorate('مكان غير معروف'), null);
});

test('mapOrgType و normalizePhone', () => {
  assert.equal(mapOrgType('جامعة'), 'university');
  assert.equal(mapOrgType('مدرسة'), 'school');
  assert.equal(mapOrgType('شيء آخر'), 'other');
  assert.equal(normalizePhone('00967 777 123 456'), '+967777123456');
});

test('robots: المنع والسماح وقاعدة الأطول', () => {
  const txt = ['User-agent: *', 'Disallow: /admin', 'Allow: /admin/public', '', 'User-agent: otherbot', 'Disallow: /'].join('\n');
  const rules = parseRobots(txt);
  assert.equal(isAllowedByRobots(rules, '/universities'), true);
  assert.equal(isAllowedByRobots(rules, '/admin/secret'), false);
  assert.equal(isAllowedByRobots(rules, '/admin/public/list'), true);
});

test('HDX: تحويل المعالم مع فلترة المحافظة والحد', () => {
  const features = [
    {
      geometry: { type: 'Point', coordinates: [44.2, 15.3] },
      properties: { id: 'node/1', name: 'مدرسة صنعاء الأولى', amenity: 'school', adm1_name: "Sana'a City", adm2_name: 'Bani Al Harith' },
    },
    {
      geometry: { type: 'Point', coordinates: [44.9, 15.4] },
      properties: { id: 'node/2', name: 'مدرسة صنعاء الثانية', amenity: 'kindergarten', adm1_name: "Sana'a", adm2_name: 'Bani Hushaysh' },
    },
    {
      geometry: { type: 'Point', coordinates: [45.0, 12.8] },
      properties: { id: 'node/3', name: 'مدرسة عدن', amenity: 'school', adm1_name: 'Aden', adm2_name: 'Al Mansura' },
    },
    {
      geometry: null,
      properties: { id: 'node/4', name: null, amenity: 'school', adm1_name: "Sana'a City" },
    },
  ];
  const result = mapHdxFeatures(features, { country: 'YE', governorate: 'أمانة العاصمة', limit: 5 }, '2026-12-21T00:00:00.000Z');
  assert.equal(result.records.length, 1);
  assert.equal(result.seen, 1);
  assert.equal(result.records[0].name, 'مدرسة صنعاء الأولى');
  assert.equal(result.records[0].governorate, 'أمانة العاصمة');
  assert.equal(result.records[0].latitude, 15.3);
  assert.equal(result.records[0].longitude, 44.2);
  assert.equal(result.records[0].rawUrl, 'https://www.openstreetmap.org/node/1');
  assert.match(result.note ?? '', /بلا اسم/);

  const all = mapHdxFeatures(features, { country: 'YE', limit: 1 }, '2026-12-21T00:00:00.000Z');
  assert.equal(all.records.length, 1);
  assert.equal(all.seen, 3);
});

test('Wikidata: يحوّل النتائج ويرفض تخمين المحافظة', () => {
  const bindings = [
    {
      item: { value: 'http://www.wikidata.org/entity/Q1' },
      itemLabel: { value: 'جامعة صنعاء' },
      coord: { value: 'Point(44.18446667 15.36509167)' },
      website: { value: 'https://sanaauniv.edu.ye' },
      types: { value: 'جامعة|مؤسسة تعليم عالي' },
      govs: { value: 'صنعاء' },
    },
    {
      item: { value: 'http://www.wikidata.org/entity/Q2' },
      itemLabel: { value: 'جامعة حضرموت' },
      types: { value: 'جامعة' },
      govs: { value: 'تريم' },
    },
    {
      item: { value: 'http://www.wikidata.org/entity/Q3' },
      itemLabel: { value: 'جامعة عدن' },
      types: { value: 'جامعة' },
      govs: { value: 'عدن' },
    },
  ];
  const res = mapWikidataBindings(bindings, { country: 'YE', governorate: 'صنعاء' }, '2026-12-21T00:00:00.000Z');
  assert.equal(res.records.length, 1);
  assert.equal(res.records[0].externalId, 'Q1');
  assert.equal(res.records[0].type, 'university');
  assert.equal(res.records[0].governorate, 'صنعاء');
  assert.equal(res.records[0].latitude, 15.36509167);
  const all = mapWikidataBindings(bindings, { country: 'YE' }, '2026-12-21T00:00:00.000Z');
  const hadramawt = all.records.find((r) => r.name === 'جامعة حضرموت');
  assert.equal(hadramawt?.governorate, undefined);
  assert.equal(hadramawt?.district, 'تريم');
});

test('CSV: علامات تنصيص ومحدد تلقائي', () => {
  const rows = parseCsv('\uFEFFالاسم;المحافظة;النوع\n"مدرسة الأمل; فرع 1";صنعاء;مدرسة\n"معهد ""النهضة""";عدن;معهد\n');
  assert.equal(rows.length, 3);
  assert.equal(rows[1][0], 'مدرسة الأمل; فرع 1');
  assert.equal(rows[2][0], 'معهد "النهضة"');
  const recs = rowsToRawRecords(rows, '2026-12-21T00:00:00.000Z');
  assert.equal(recs.records.length, 2);
  assert.equal(recs.records[0].governorate, 'صنعاء');
  assert.equal(recs.records[0].type, 'school');
  assert.equal(recs.records[1].type, 'institute');
  assert.match(recs.records[0].externalId ?? '', /^manual-/);
});

test('XLSX: قراءة أول ورقة من ملف بسيط', () => {
  const sharedStrings = `<?xml version="1.0"?><sst><si><t>الاسم</t></si><si><t>المحافظة</t></si><si><t>مدرسة الأمل</t></si><si><t>عدن</t></si></sst>`;
  const sheet = `<?xml version="1.0"?><worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" t="s"><v>3</v></c></row></sheetData></worksheet>`;
  const workbook = `<?xml version="1.0"?><workbook><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  const rels = `<?xml version="1.0"?><Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;
  const zip = zipSync({
    'xl/workbook.xml': strToU8(workbook),
    'xl/_rels/workbook.xml.rels': strToU8(rels),
    'xl/sharedStrings.xml': strToU8(sharedStrings),
    'xl/worksheets/sheet1.xml': strToU8(sheet),
  });
  const parsed = parseManualFile('schools.xlsx', zip, '2026-12-21T00:00:00.000Z');
  assert.equal(parsed.records.length, 1);
  assert.equal(parsed.records[0].name, 'مدرسة الأمل');
  assert.equal(parsed.records[0].governorate, 'عدن');
});

test('decideMatch: إنشاء، دمج، أو مراجعة', () => {
  assert.equal(decideMatch([], 'عدن').type, 'create');
  assert.deepEqual(decideMatch([{ orgId: 'a', governorate: 'عدن' }], 'عدن'), { type: 'merge', orgId: 'a' });
  assert.equal(decideMatch([{ orgId: 'a', governorate: 'صنعاء' }], 'عدن').type, 'needs_review');
  assert.equal(decideMatch([{ orgId: 'a', governorate: null }], 'عدن').type, 'needs_review');
});

test('valuesAgree: الإحداثيات والهاتف والموقع', () => {
  assert.equal(valuesAgree('coordinates', '15.30000,44.20000', '15.30002,44.20001'), true);
  assert.equal(valuesAgree('coordinates', '15.30000,44.20000', '15.50000,44.20000'), false);
  assert.equal(valuesAgree('phone', '+967777123456', '777 123 456'), true);
  assert.equal(valuesAgree('website', 'https://Example.com/', 'http://example.com'), true);
  assert.equal(valuesAgree('name', 'مدرسة الأمل', 'مدرسة الأمل'), true);
});
