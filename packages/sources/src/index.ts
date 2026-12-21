/**
 * طبقة مصادر البحث والاستخراج — الواجهة الموحدة (المرحلة 4).
 * لا يوجد هنا أي محرك استخراج بعد؛ هذه العقود التي ستُبنى عليها المحولات.
 */

export type SourceAccess = 'api' | 'public_html' | 'manual_import';
export type SourceCapability = 'list' | 'details' | 'contacts' | 'pricing';

export interface DiscoveryQuery {
  country: string;
  governorate?: string;
  district?: string;
  orgTypes?: string[];
  keywords?: string[];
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

export interface SourceAdapter {
  id: string;
  sector: string;
  access: SourceAccess;
  /** شروط استخدام المصدر إن وُجدت. يجب مراجعتها قبل التفعيل. */
  termsUrl?: string;
  capabilities: SourceCapability[];
  discover(query: DiscoveryQuery): AsyncIterable<RawRecord>;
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
