/**
 * إنشاء مساحة عمل ومستخدم أول (مالك) — يُنشئ ملف SQL لتطبيقه على Cloudflare D1.
 *
 * الاستخدام:
 *   npm run user:create -- <email> <password> <tenant-name> [tenant-slug]
 *
 * المخرجات: ملف .bootstrap.sql في جذر المشروع، ثم طبّقه بأمر wrangler المطبوع.
 * كلمة المرور تُجزَّأ محليًا ولا تُكتب كنص صريح.
 */

import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { hashPassword } from '@madar/core';

function sqlText(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

async function main() {
  const [emailArg, password, tenantName, slugArg] = process.argv.slice(2);
  if (!emailArg || !password || !tenantName) {
    console.error('الاستخدام: npm run user:create -- <email> <password> <tenant-name> [tenant-slug]');
    process.exit(1);
  }

  const email = emailArg.trim().toLowerCase();
  const slug =
    (slugArg ?? tenantName)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'workspace';

  const now = Date.now();
  const tenantId = randomUUID();
  const userId = randomUUID();
  const passwordHash = await hashPassword(password);

  const sql = [
    `-- Madar Intelligence bootstrap — أُنشئ بواسطة scripts/create-user.ts`,
    `-- لا ترفع هذا الملف إلى المستودع (يحتوي تجزئة كلمة المرور).`,
    `INSERT INTO tenants (id, name, slug, sector_key, created_at) VALUES (${sqlText(tenantId)}, ${sqlText(tenantName)}, ${sqlText(slug)}, 'education', ${now});`,
    `INSERT INTO users (id, email, name, password_hash, is_active, created_at) VALUES (${sqlText(userId)}, ${sqlText(email)}, 'مالك المنصة', ${sqlText(passwordHash)}, 1, ${now});`,
    `INSERT INTO memberships (tenant_id, user_id, role, created_at) VALUES (${sqlText(tenantId)}, ${sqlText(userId)}, 'owner', ${now});`,
    `INSERT INTO audit_log (id, tenant_id, actor_type, actor_id, action, entity_type, entity_id, created_at) VALUES (${sqlText(randomUUID())}, ${sqlText(tenantId)}, 'system', NULL, 'bootstrap.owner_created', 'user', ${sqlText(userId)}, ${now});`,
    '',
  ].join('\n');

  writeFileSync('.bootstrap.sql', sql, 'utf8');
  console.log(`تم إنشاء مساحة العمل "${tenantName}" والمستخدم ${email} بدور المالك.`);
  console.log('ملف SQL جاهز في .bootstrap.sql — طبّقه على D1 بأمر:');
  console.log('  npm run db:apply:bootstrap -w @madar/web -- --remote');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
