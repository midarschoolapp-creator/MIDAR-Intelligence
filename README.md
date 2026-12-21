# Madar Intelligence

منظومة ذكاء أعمال واكتشاف تجاري مدعومة بالذكاء الاصطناعي. أول تطبيق عملي لها: السوق التعليمي في اليمن، وأول عميل: مدار School.

> الحالة: **المرحلة الرابعة مكتملة ومنشورة** — الموقع يعمل على Cloudflare Workers مع قاعدة D1: https://madar-intelligence.schoolmidar.workers.dev (الدخول من `/login`، والعقل المركزي من `/dashboard/brain`، ومصادر البيانات من `/dashboard/sources`). محرك التوجيه محلل عربي محلي بقواعد ثابتة (بدون نموذج لغوي مدفوع). لم تُفعَّل أي خدمة مدفوعة.

## المستندات

| الملف | المحتوى |
|---|---|
| [docs/architecture.md](docs/architecture.md) | دراسة المعمارية والقرارات التقنية ونموذج البيانات والأمان |
| [docs/execution-plan.md](docs/execution-plan.md) | خطة التنفيذ التفصيلية على 8 مراحل ومعايير القبول |
| [docs/sources-matrix.md](docs/sources-matrix.md) | مصفوفة أولية لمصادر المؤسسات التعليمية في اليمن (آلي مقابل يدوي) |

## هيكل المشروع

```
madar-intelligence/
├─ apps/
│  └─ web/                     واجهة Next.js 15 (عربية RTL) تعمل على Cloudflare Workers
│     ├─ wrangler.jsonc        إعداد Workers + ربط قاعدة D1 باسم DB
│     ├─ open-next.config.ts   إعداد OpenNext للنشر على Cloudflare
│     └─ src/
│        ├─ app/
│        │  ├─ login/          صفحة تسجيل الدخول
│        │  ├─ dashboard/      لوحة محمية بالجلسة والصلاحيات
│        │  └─ api/auth/       مسارا الدخول والخروج
│        └─ lib/              الجلسة واتصال D1
├─ packages/
│  ├─ core/                    الأدوار والصلاحيات + تشفير كلمات المرور وتوقيع الجلسات
│  ├─ db/                      مخطط Drizzle لـ SQLite/D1 + الترحيلات + سجل التدقيق
│  ├─ sources/                 محولات المصادر (HDX، Wikidata، يدوي) وسياسة الجلب ومحرك التحقق (المرحلة 4)
│  └─ agents/                  تعريفات الوكلاء (المرحلة 3)
├─ scripts/create-user.ts      توليد SQL لإنشاء أول مساحة عمل ومالك
├─ docs/
├─ .env.example
└─ package.json                npm workspaces
```

## ما الذي أُنجز في المرحلة الثانية

- **هيكل مستقل:** monorepo بأربع حزم مستقلة، منفصل تمامًا عن مدار School، ومهيأ للنشر على Cloudflare Workers عبر OpenNext.
- **قاعدة البيانات:** 21 جدولًا في **Cloudflare D1 (SQLite)** مع Drizzle ORM، وملف ترحيل SQL جاهز في `packages/db/migrations/`. تغطي: المساحات، القطاعات، الأسواق، المستخدمين والصلاحيات، المصادر، المؤسسات والمواقع وجهات الاتصال، الأدلة (Assertions) مع المصدر والثقة والتحقق، المنافسين والأسعار، الفرص، التقييم، خط المبيعات والأنشطة، المهام وتشغيلات الوكلاء، الموافقات، التكاليف، وسجل التدقيق.
- **الصلاحيات:** 5 أدوار (مالك، مدير، محلل، مبيعات، مشاهد) × 14 صلاحية، مصدرها ملف واحد `packages/core/src/rbac.ts`، مع اختبارات.
- **الدخول:** جلسة موقّعة (HMAC-SHA256) في كوكي httpOnly، وكلمات مرور PBKDF2-SHA256 (100 ألف تكرار). كل دخول يُسجَّل في `audit_log`.
- **الواجهة:** صفحة دخول عربية RTL، ولوحة محمية تعرض الدور والصلاحيات وحالة المرحلة.

## المرحلة الثالثة: العقل المركزي والوكلاء

- **المحادثة العربية:** صفحة `/dashboard/brain` تحفظ المحادثة والرسائل في جدولي `conversations` و `messages` (ترحيل `0001`).
- **المنسق (Supervisor):** يفهم الأمر العربي بقواعد محلية (`packages/agents/src/router.ts`)، يستخرج المعطيات (محافظة، نوع مؤسسة، اسم)، يوزّع على الوكلاء، يجمع الإقيقة مع مصادرها.
- **5 وكلاء متخصصون:** الاكتشاف، التحقق، التحليل، المبيعات والمتابعة، ذكاء الأعمال (`packages/agents/src/agents.ts`).
- **أدوات محددة مسبقًا مع Zod:** `packages/agents/src/tools.ts` — لا SQL حر من النموذج أو المستخدم.
- **الإنسان في الحلقة:** وكيل المبيعات ينشئ مسودة وطلب موافقة (`approvals`, حالة pending) ولا يرسل شيئًا.
- **الشفافية:** كل أمر يسجل في `agent_runs` و `usage_costs` (تكلفة 0.00 حاليًا) و `audit_log`، وحد تكلفة يومي `BRAIN_DAILY_BUDGET_USD` (افتراضي 5$).
- **الحد الحالي:** لا يوجد اتصال بأي نموذج ذكاء اصطناعي مدفوع؛ المحرك الحالي محلل عربي محلي بقواعد ثابتة. أي إضافة لنموذج مدفوع تحتاج موافقتك أولًا.
- **بيانات تجريبية:** `npm run sample:seed -- <tenant-id>` ينتج `.sample-seed.sql` بمؤسسات موسومة `is_sample=true` (ليست بيانات حقيقية).

## المرحلة الرابعة: محركات المصادر والتحقق

- **العقود والسياسة (`packages/sources`):** `SourceAdapter` موحّد + سجل مصادر (`registry.ts`) لكل مصدر ترخيصه وحالته وسبب تعطيله، وفحص `robots.txt` (`policy.ts`) وحد معدل الطلبات، ومعرّف طلب واضح.
- **المحولات المفعّلة:**
  - **HDX / OpenStreetMap** (`hdx_osm_education`): تنزيل حزمة GeoJSON الرسمية من HDX (ODbL)، مع فلترة بالمحافظة والمديرية والنوع والحد الأقصى.
  - **Wikidata** (`wikidata_education`): استعلام SPARQL لمؤسسات التعليم العالي في اليمن (CC0)، بلا تخمين للمحافظة.
  - **استيراد يدوي** (`manual_csv_import`): CSV/TSV/XLSX مع معاينة قبل الاستيراد.
- **غير المفعّلة بشفافية:** وزارة التعليم العالي، اليمن Edu، EMIS — تظهر في الواجهة مع سبب عدم التفعيل.
- **محرك التحقق (`ingest.ts`):** دمج التكرار بنفس الاسم المطبَّع + نفس المحافظة، و«يحتاج مراجعة» عند تشابه الأسماء في محافظة أخرى، ودرجة ثقة لكل دليل (`assertions`)، و«موثّق» فقط عندما يتفق مصدران مستقلان، و«تعارض» عند اختلاف القيم.
- **تتبّع المصدر:** جدول `source_records` يربط كل سجل خام بمؤسسته مع تاريخ الجلب ونوع المطابقة، وجداول `source_runs` و`source_registry` تسجّل التشغيلات والنتائج (ترحيل `0004_phase4_sources.sql`).
- **الواجهة:** `/dashboard/sources` — إحصاءات، تشغيل مصدر آلي، رفع ملف مع معاينة، سجل المصادر وسياساتها، آخر التشغيلات، وتقرير تغطية صادق.
- **اختبار حقيقي (2026-12-21، محافظة واحدة):**
  - HDX على أمانة العاصمة: قرأ 429 معلمًا داخل النطاق (واستبعد 732 بلا اسم)، أدخل 40: 37 مؤسسة جديدة و3 مدموجة، 184 دليلًا. إعادة التشغيل نفسه: 40 مُتخطّى (لا تكرار).
  - Wikidata على صنعاء: 13 مؤسسة جديدة، 55 دليلًا.
  - استيراد ملف CSV: معاينة ناجحة، ثم صف يطابق «مدرسة بيرزاهر» دُمج مع سجل HDX ووثّق 3 أدلة (اتفاق مصدرين).
  - التغطية محدودة بما هو متاح في هذه المصادر فقط، ولا ندّعي تغطية كاملة.

## التشغيل المحلي

```bash
npm install
cp .env.example apps/web/.dev.vars   # ثم عدّل AUTH_SECRET
npm run dev                          # http://localhost:3000
```

> في التطوير المحلي يوفّر OpenNext ربط D1 المحلي عبر Wrangler. شغّل `npm run db:migrate:local -w @madar/web` مرة واحدة لتطبيق الترحيل على قاعدة D1 المحلية.

## النشر الفعلي (تم)

- رابط الموقع: https://madar-intelligence.schoolmidar.workers.dev
- قاعدة D1: `madar-intelligence` (المعرّف في `apps/web/wrangler.jsonc`)
- سر الجلسات `AUTH_SECRET` محفوظ في Worker (غير موجود في المستودع).
- حساب المالك: `schoolmidar@gmail.com` (كلمة المرور أُعطيت للمستخدم مرة واحدة، يجب تغييرها).

## النشر على Cloudflare (مرجع)

كل شيء داخل حساب Cloudflare واحد. لا نحتاج Neon ولا أي قاعدة خارجية.

```bash
# 1) تسجيل الدخول إلى Cloudflare
npx wrangler login

# 2) إنشاء قاعدة D1
npx wrangler d1 create madar-intelligence
#    انسخ database_id وضعه في apps/web/wrangler.jsonc مكان REPLACE_WITH_D1_DATABASE_ID

# 3) تطبيق ترحيل قاعدة البيانات
npm run db:migrate:remote -w @madar/web

# 4) إعداد سر الجلسات
cd apps/web && npx wrangler secret put AUTH_SECRET

# 5) إنشاء أول مساحة عمل ومالك (من جذر المشروع)
npm run user:create -- owner@example.com "كلمة-مرور-قوية" "مدار Intelligence"
npm run db:apply:bootstrap -w @madar/web -- --remote

# 6) بناء ونشر العامل
npm run cf:deploy -w @madar/web
```

> ملف `.bootstrap.sql` يحتوي تجزئة كلمة المرور؛ لا ترفعه إلى المستودع (مستبعد في `.gitignore`).

### الربط بـ Cloudflare Workers Builds (نشر تلقائي من GitHub)

1. أنشئ قاعدة D1 باسم `madar-intelligence` من لوحة Cloudflare، وضع `database_id` في `apps/web/wrangler.jsonc` مكان `REPLACE_WITH_D1_DATABASE_ID`.
2. من **Workers & Pages** اختر **Create** ثم **Workers** ثم **Import a repository**، واختر مستودع `MIDAR-Intelligence` (يتطلب السماح لتطبيق Cloudflare على GitHub بالوصول إلى المستودع).
3. الإعدادات:
   - Production branch: `main`
   - Root directory: `apps/web`
   - Build command: `cd ../.. && npm ci && npm run cf:build -w @madar/web`
   - Deploy command: `cd ../.. && npm run cf:deploy -w @madar/web`
4. في إعدادات العامل أضف المتغير السري `AUTH_SECRET` (قيمة عشوائية طويلة).
5. بعد أول نشر طبّق الترحيلات مرة واحدة: `npm run db:migrate:remote -w @madar/web` (أو من طرفية D1 في اللوحة)، ثم أنشئ حساب المالك.

## الفحوص

```bash
npm run typecheck    # فحص الأنواع لكل الحزم
npm test             # اختبارات الصلاحيات والتشفير والجلسات
npm run build        # بناء واجهة Next.js
npm run cf:build -w @madar/web   # بناء حزمة Cloudflare Workers
```

## المستودع

- مستودع GitHub: `midarschoolapp-creator/MIDAR-Intelligence` (فارغ؛ الملفات هنا جاهزة للرفع).
- لا يحتوي المشروع على أي بيانات حقيقية، ولا يتصل بأي مشروع أو قاعدة بيانات تابعة لمدار School.

## الخطوة التالية

المرحلة الخامسة: ملفات المؤسسات وتحليل الفرص (درجة ملاءمة قابلة للتفسير، احتياجات محتملة موسومة كاستنتاج، شاشة ملف المؤسسة).
