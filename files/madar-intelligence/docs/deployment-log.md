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

## 2026-12-21 — نشر المرحلة 3 (العقل المركزي والوكلاء)

- ترحيل `0001_swift_tarantula.sql`: جدولا `conversations` و `messages`.
- بيانات تجريبية: 5 مؤسسات موسومة `is_sample=true` (غير حقيقية) لاختبار الوكلاء.
- المكونات: `/dashboard/brain` (محادثة عربية) و `/api/chat` (POST) + حزمة `@madar/agents` (منسق + 5 وكلاء + أدوات Zod) + سجل تشغيلات وتكلفة وحد يومي.
- المحرك: `rule-router-v1` — محلل عربي محلي بقواعد ثابتة، بدون أي استدعاء لنموذج مدفوع (التكلفة 0.00$).
- فحوص ناجحة: 21/21 اختبار، typecheck لكل الحزم، الدخول، فتح `/dashboard/brain`، وأوامر فعلية (“اعرض المدارس في صنعاء”، “تقرير”، “حلل مدرسة النور”، “اكتب رسالة لمدرسة النور”، “تحقق”): 5 تشغيلات وكلاء مسجلة، طلب موافقة واحد `outreach.send` بحالة pending، درجة ملاءمة 90/100 محفوظة، ولا شيء أُرسل خارجيًا.
- ملاحظة تشغيل: بعد تغيير الصفحات شغّل `npm run cf:build -w @madar/web` ثم `npx wrangler deploy --config apps/web/wrangler.jsonc` (نشر قديم بلا إعادة بناء أظهر 404 للمسارات الجديدة).

### التكلفة

| البند | التكلفة |
|---|---|
| Workers + D1 | 0 (خطة مجانية) |
| العقل المركزي (محلل محلي) | 0 |
| الإجمالي | 0 |
