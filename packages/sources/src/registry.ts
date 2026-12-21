/**
 * سجل المصادر — مصدر الحقيقة الوحيد لسياسات المصادر وتغطيتها.
 * `enabled: true` فقط للمصادر التي سُمح باستخراجها آليًا بعد فحص robots/الترخيص.
 * المصادر الأخرى تظهر للشفافية مع سبب عدم تفعيلها.
 */

import type { SourceDefinition } from './types';

export const SOURCE_REGISTRY: SourceDefinition[] = [
  {
    id: 'hdx_osm_education',
    name: 'المرافق التعليمية في اليمن — HOT/OpenStreetMap على HDX',
    sector: 'education',
    access: 'api',
    url: 'https://data.humdata.org/dataset/hotosm_yem_education_facilities',
    termsUrl: 'https://data.humdata.org/dataset/hotosm_yem_education_facilities',
    license: 'Open Database License (ODbL) — يلزم نسب البيانات إلى OpenStreetMap',
    automatedExtractionAllowed: true,
    checkRobots: false,
    rateLimitPerMinute: 4,
    baseConfidence: 70,
    enabled: true,
    coverageNote:
      'تنزيل مباشر لحزمة GeoJSON من HDX. التغطية غير مكتملة: المدن أفضل من الريف، وبعض السجلات بلا اسم أو بلا إحداثيات. الأسماء كما سجّلها متطوعو OpenStreetMap ولم تُحقَّق ميدانيًا.',
  },
  {
    id: 'wikidata_education',
    name: 'Wikidata — مؤسسات التعليم العالي في اليمن (SPARQL)',
    sector: 'education',
    access: 'api',
    url: 'https://query.wikidata.org/',
    termsUrl: 'https://www.wikidata.org/wiki/Wikidata:Licensing',
    license: 'CC0',
    automatedExtractionAllowed: true,
    checkRobots: false,
    rateLimitPerMinute: 4,
    baseConfidence: 75,
    enabled: true,
    coverageNote:
      'يغطي جامعات وكليات مسجلة في Wikidata فقط، وغالبًا بلا أرقام تواصل. المحافظة تُستخرج من التقسيم الإداري المسجّل وقد تكون مدينة/مديرية لا محافظة، فلا تُخمَّن.',
  },
  {
    id: 'manual_csv_import',
    name: 'استيراد يدوي — ملف CSV أو Excel',
    sector: 'education',
    access: 'manual_import',
    url: undefined,
    termsUrl: undefined,
    license: 'يعتمد على مصدر الملف؛ يتحقق المستورد من صحة ترخيصه',
    automatedExtractionAllowed: true,
    checkRobots: false,
    rateLimitPerMinute: 60,
    baseConfidence: 60,
    enabled: true,
    coverageNote:
      'يقرأ ملفًا يرفعه المستخدم (CSV أو XLSX). جودة البيانات تعتمد كليًا على دقة الملف ومصدره؛ لا نتحقق من صحتها ميدانيًا.',
  },
  {
    id: 'moheye_universities',
    name: 'وزارة التعليم العالي — صفحات الجامعات',
    sector: 'education',
    access: 'public_html',
    url: 'https://www.moheye.net/public-universities',
    termsUrl: 'https://www.moheye.net/robots.txt',
    license: 'غير محدد — robots: use=reference, ai-train=no',
    automatedExtractionAllowed: false,
    checkRobots: true,
    rateLimitPerMinute: 3,
    baseConfidence: 80,
    enabled: false,
    disabledReason: 'لم يُفعَّل بعد: يلزم بناء محول صفحات HTML ومراجعة الشروط وحقول التواصل قبل التفعيل.',
    coverageNote: 'مصدر رسمي قوي للتعليم العالي. robots.txt يسمح بالمرجعية ويمنع التدريب.',
  },
  {
    id: 'yemen_edu',
    name: 'اليمن Edu — دليل المؤسسات التعليمية',
    sector: 'education',
    access: 'public_html',
    url: 'https://yemen-edu.com/universities',
    termsUrl: 'https://yemen-edu.com/',
    license: 'شروط الاستخدام: للاستخدام التعليمي والبحثي فقط',
    automatedExtractionAllowed: false,
    checkRobots: true,
    rateLimitPerMinute: 2,
    baseConfidence: 55,
    enabled: false,
    disabledReason: 'الشروط لا تسمح صراحة بالاستخراج الآلي ولا يوجد إذن. يُستخدم كمرجع بشري فقط.',
    coverageNote: 'يدّعي 163 مؤسسة، والأرقام غير متحقق منها.',
  },
  {
    id: 'emis_moe',
    name: 'نظام EMIS — وزارة التربية والتعليم',
    sector: 'education',
    access: 'manual_import',
    url: 'https://moe-ye.org/',
    license: 'بيانات داخلية للموظفين',
    automatedExtractionAllowed: false,
    checkRobots: true,
    rateLimitPerMinute: 1,
    baseConfidence: 85,
    enabled: false,
    disabledReason: 'يتطلب تسجيل دخول الموظفين. لا نتجاوز تسجيل الدخول؛ البديل ملف رسمي منشور يُرفع يدويًا.',
    coverageNote: 'أوسع مصدر محتمل للمدارس، لكنه غير متاح علنًا.',
  },
];

export function getSourceDefinition(id: string): SourceDefinition | undefined {
  return SOURCE_REGISTRY.find((s) => s.id === id);
}

/** تعريفات قابلة للتشغيل من الواجهة الآن. */
export function enabledSourceDefinitions(): SourceDefinition[] {
  return SOURCE_REGISTRY.filter((s) => s.enabled);
}
