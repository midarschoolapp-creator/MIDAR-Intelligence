/**
 * الوكلاء — التعريفات الأساسية (المرحلة 3).
 * 6 وكلاء متخصصون + منسق مركزي. لا منطق تنفيذ بعد.
 */

export const AGENT_KEYS = [
  'discovery', // الاكتشاف والبحث
  'verification', // التحقق ودمج الكيانات
  'analysis', // الملف والاحتياجات والمنافسون والتقييم
  'sales', // مسودات التواصل والمتابعة
  'bi', // ذكاء الأعمال والتوصيات
] as const;
export type AgentKey = (typeof AGENT_KEYS)[number];

export const AGENT_LABELS: Record<AgentKey, string> = {
  discovery: 'وكيل الاكتشاف والبحث',
  verification: 'وكيل التحقق',
  analysis: 'وكيل التحليل',
  sales: 'وكيل المبيعات والمتابعة',
  bi: 'وكيل ذكاء الأعمال',
};

/**
 * تصنيف الأداة:
 * - read: قراءة بيانات داخلية أو مصادر عامة
 * - write: كتابة داخل قاعدة بيانات المشروع
 * - external: إجراء خارجي حساس (إرسال، تصدير للخارج، شراء) → يتطلب موافقة
 */
export type ToolEffect = 'read' | 'write' | 'external';

export interface ToolSpec {
  name: string;
  effect: ToolEffect;
  description: string;
}
