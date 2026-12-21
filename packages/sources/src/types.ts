/**
 * عقود طبقة المصادر — المرحلة 4.
 * كل سجل خام يحمل مصدره وتاريخ جلبه، ولا يُعامل كحقيقة حتى يمر على محرك التحقق.
 */

export type SourceAccess = 'api' | 'public_html' | 'manual_import' | 'official_file';
export type SourceCapability = 'list' | 'details' | 'contacts' | 'pricing';

export interface DiscoveryQuery {
  country: string;
  governorate?: string;
  district?: string;
  orgTypes?: string[];
  keywords?: string[];
  /** الحد الأقصى لعدد السجلات المُدخلة في التشغيل الواحد. */
  limit?: number;
}

/** سجل خام كما وصل من المصدر، قبل التحقق وقبل اعتباره حقيقة. */
export interface RawRecord {
  externalId?: string;
  name: string;
  type?: string;
  governorate?: string;
  district?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  phone?: string;
  email?: string;
  website?: string;
  rawUrl?: string;
  fetchedAt: string;
}

/** نتيجة الاكتشاف: السجلات المطابقة للاستعلام + إجمالي ما رآه المحول قبل تطبيق الحد. */
export interface DiscoveryResult {
  records: RawRecord[];
  /** عدد السجلات التي طابقت الفلتر في المصدر (قبل الحد الأقصى). */
  seen: number;
  /** ملاحظة تغطية صادقة من المحول (ما يغطيه وما لا يغطيه). */
  note?: string;
}

export interface SourceAdapter {
  id: string;
  name: string;
  sector: string;
  access: SourceAccess;
  /** شروط استخدام المصدر إن وُجدت. يجب مراجعتها قبل التفعيل. */
  termsUrl?: string;
  capabilities: SourceCapability[];
  discover(query: DiscoveryQuery): Promise<DiscoveryResult>;
  fetchDetails?(ref: string): Promise<RawRecord>;
}

export interface SourcePolicy {
  /** حد الطلبات في الدقيقة */
  rateLimitPerMinute: number;
  /** يجب فحص robots.txt قبل أي جلب HTML آلي */
  checkRobots: boolean;
  /** هل يُسمح بالاستخراج الآلي؟ المصادر غير المسموحة تُستخدم كاستيراد يدوي فقط. */
  automatedExtractionAllowed: boolean;
}

/** تعريف مصدر في السجل (يُعرض في الواجهة ويُخزَّن في source_registry). */
export interface SourceDefinition extends SourcePolicy {
  id: string;
  name: string;
  sector: string;
  access: SourceAccess;
  url?: string;
  termsUrl?: string;
  license?: string;
  enabled: boolean;
  baseConfidence: number;
  /** وصف صادق لما يغطيه المصدر وما ينقصه. */
  coverageNote: string;
  /** سبب عدم التفعيل إن كان معطّلًا. */
  disabledReason?: string;
}
