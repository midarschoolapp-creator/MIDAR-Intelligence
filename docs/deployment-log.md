# سجل النشر — Madar Intelligence

## 2026-12-21 — أول نشر فعلي (المرحلة 2)

| البند | القيمة |
|---|---|
| رابط الموقع | https://madar-intelligence.schoolmidar.workers.dev |
| الحساب | Schoolmidar@gmail.com's Account (`7217b017054849f7df9ad794606f86a0`) |
| العامل (Worker) | `madar-intelligence` |
| قاعدة D1 | `madar-intelligence` — `7e02d62b-5c75-41fb-9c65-70298f7db46c` (منطقة ENAM) |
| الترحيلات | `0000_material_justin_hammer.sql` مطبق — 22 جدولًا |
| سر الجلسات | `AUTH_SECRET` (64 حرفًا عشوائيًا) محفوظ في Worker فقط |
| المالك | `schoolmidar@gmail.com` — دور owner، مساحة العمل `331ef96a-5672-4e42-8393-349c3fb4f37b` |
| التكلفة | 0 — الخطة المجانية فقط (Workers + D1) |

### فحوص النشر

- `POST /api/auth/login` → 200 مع كوكي `madar_session` (HttpOnly, Secure, 7 أيام).
- `GET /dashboard` بدون كوكي → 307 إلى `/login`.
- `GET /dashboard` مع كوكي المالك → 200، وتظهر لوحة القيادة والدور «المالك».
- `audit_log` يحتوي: `bootstrap.owner_created` ثم `auth.login`.

### ملاحظات

- رمز Cloudflare المستخدم: Custom Account API token بصلاحيات Workers Scripts (Legacy) Edit و D1 Edit و Account Settings Read. يُفضَّل تجديده قبل انتهاء مدته.
- لا تُحفظ كلمة مرور المالك في المستودع؛ أُعطيت للمستخدم في المحادثة مرة واحدة. لا توجد بعد شاشة لتغيير كلمة المرور — تُضاف في المرحلة التالية.
- الرابط يعمل على نطاق `workers.dev` فقط حاليًا (لا نطاق مخصص).
