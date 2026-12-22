/**
 * بيانات تجريبية لاختبار العقل المركزي (المرحلة 3).
 * كل السجلات موسومة is_sample=true ولا تُعرض أبدًا كبيانات حقيقية.
 *
 * الاستخدام:
 *   npm run sample:seed -- <tenant-id>
 * ثم طبّق الملف الناتج: .sample-seed.sql على D1.
 */

import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';

function sqlText(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

const tenantId = process.argv[2];
if (!tenantId) {
  console.error('الاستخدام: npm run sample:seed -- <tenant-id>');
  process.exit(1);
}

const now = Date.now();
const sourceId = randomUUID();

const sampleOrgs = [
  {
    name: 'مدرسة النور التجريبية',
    type: 'school',
    governorate: 'صنعاء',
    district: 'مديرية تجريبية',
    website: 'https://example.com/alnoor',
    description: 'مؤسسة تعليمية تجريبية لاختبار النظام (ليست مؤسسة حقيقية).',
    withContact: true,
  },
  {
    name: 'أكاديمية الأفق التجريبية',
    type: 'academy',
    governorate: 'عدن',
    district: 'مديرية تجريبية',
    website: 'https://example.com/ufuq',
    description: 'أكاديمية تجريبية لاختبار النظام (ليست مؤسسة حقيقية).',
    withContact: true,
  },
  {
    name: 'معهد المستقبل التجريبي',
    type: 'institute',
    governorate: 'تعز',
    district: 'مديرية تجريبية',
    website: null,
    description: 'معهد تجريبي لاختبار النظام (ليست مؤسسة حقيقية).',
    withContact: true,
  },
  {
    name: 'مركز اللسان التجريبي',
    type: 'language_center',
    governorate: 'صنعاء',
    district: 'مديرية تجريبية',
    website: null,
    description: null,
    withContact: false,
  },
  {
    name: 'روضة البراعم التجريبية',
    type: 'nursery',
    governorate: 'الحديدة',
    district: 'مديرية تجريبية',
    website: null,
    description: 'روضة تجريبية لاختبار النظام (ليست مؤسسة حقيقية).',
    withContact: false,
  },
];

const lines: string[] = [
  '-- Madar Intelligence — بيانات تجريبية (is_sample=true). ليست بيانات حقيقية.',
  `INSERT OR IGNORE INTO sectors (key, name_ar, description, config, created_at) VALUES ('education', 'التعليم', 'قطاع التعليم — الحزمة الأولى', '{}', ${now});`,
  `INSERT INTO sources (id, tenant_id, adapter_id, name, url, kind, notes, created_at) VALUES (${sqlText(sourceId)}, ${sqlText(tenantId)}, 'demo_seed', 'بيانات تجريبية للاختبار', NULL, 'manual_import', 'كل السجلات الناتجة عنها موسومة is_sample=true', ${now});`,
];

sampleOrgs.forEach((o, index) => {
  const orgId = randomUUID();
  lines.push(
    `INSERT INTO organizations (id, tenant_id, sector_key, name, name_normalized, type, status, website, description, is_sample, created_at, updated_at) VALUES (${sqlText(orgId)}, ${sqlText(tenantId)}, 'education', ${sqlText(o.name)}, ${sqlText(o.name)}, ${sqlText(o.type)}, 'active', ${o.website ? sqlText(o.website) : 'NULL'}, ${o.description ? sqlText(o.description) : 'NULL'}, 1, ${now}, ${now});`,
  );
  lines.push(
    `INSERT INTO org_locations (id, org_id, address, governorate, district, source_id, created_at) VALUES (${sqlText(randomUUID())}, ${sqlText(orgId)}, 'عنوان تجريبي', ${sqlText(o.governorate)}, ${sqlText(o.district)}, ${sqlText(sourceId)}, ${now});`,
  );
  if (o.withContact) {
    lines.push(
      `INSERT INTO contacts (id, org_id, channel, value, label, is_public, source_id, confidence, created_at) VALUES (${sqlText(randomUUID())}, ${sqlText(orgId)}, 'phone', ${sqlText(`000000000${index + 1}`)}, 'هاتف تجريبي', 1, ${sqlText(sourceId)}, 50, ${now});`,
    );
  }
  if (index === 0) {
    lines.push(
      `INSERT INTO opportunities (id, tenant_id, org_id, type, description, confidence, is_sample, created_at) VALUES (${sqlText(randomUUID())}, ${sqlText(tenantId)}, ${sqlText(orgId)}, 'subscription', 'فرصة تجريبية: اشتراك منصة إدارة مدارس (بيانات تجريبية).', 40, 1, ${now});`,
    );
  }
});

lines.push('');
writeFileSync('.sample-seed.sql', lines.join('\n'), 'utf8');
console.log(`تم تجهيز ${sampleOrgs.length} مؤسسات تجريبية في .sample-seed.sql — طبّقه على D1.`);
