import test from 'node:test';
import assert from 'node:assert/strict';
import { routeCommand, normalizeArabic } from './router';
import { YEMEN_GOVERNORATES } from '../../sources/src/normalize';

test('فهم أمر اكتشاف بالعربية', () => {
  const r = routeCommand('اعرض لي المدارس في صنعاء');
  assert.equal(r.intent, 'discover');
  assert.deepEqual(r.agents, ['discovery']);
  assert.equal(r.slots.governorate, 'صنعاء');
  assert.equal(r.slots.orgType, 'school');
});

test('فهم أمر التحقق', () => {
  const r = routeCommand('تحقق من البيانات المكررة');
  assert.equal(r.intent, 'verify');
  assert.ok(r.agents.includes('verification'));
});

test('فهم أمر التحليل مع اسم المؤسسة', () => {
  const r = routeCommand('حلل مدرسة النور');
  assert.equal(r.intent, 'analyze');
  assert.deepEqual(r.agents, ['analysis']);
  assert.equal(r.slots.orgType, 'school');
  assert.equal(r.slots.keyword, 'النور');
});

test('أمر المسودة يذهب لوكيل المبيعات', () => {
  const r = routeCommand('اكتب رسالة لمدرسة النور');
  assert.equal(r.intent, 'draft');
  assert.deepEqual(r.agents, ['sales']);
  assert.equal(r.slots.keyword, 'النور');
});

test('أمر التقرير يذهب لوكيل ذكاء الأعمال', () => {
  const r = routeCommand('أعطني تقريرًا عن وضع البيانات');
  assert.equal(r.intent, 'report');
  assert.deepEqual(r.agents, ['bi']);
});

test('الأمر غير المعروف يعطي مساعدة', () => {
  const r = routeCommand('مرحبا');
  assert.equal(r.intent, 'help');
  assert.equal(r.agents.length, 0);
});

test('أمر متعدد الوكلاء: تحقق وحلل', () => {
  const r = routeCommand('تحقق وحلل مدرسة النور');
  assert.ok(r.agents.includes('verification'));
  assert.ok(r.agents.includes('analysis'));
});

test('تطبيع العربية', () => {
  assert.equal(normalizeArabic('أمانة العاصمة'), 'امانه العاصمه');
  assert.equal(normalizeArabic('إب'), 'اب');
});

test('المحافظة تُطابق ككلمة مستقلة: «ابحث» و«واتساب» و«عدنان» ليست محافظات', () => {
  assert.equal(routeCommand('ابحث عن مدارس ذمار').slots.governorate, 'ذمار');
  assert.equal(routeCommand('ابحث عن مدارس في مأرب').slots.governorate, 'مأرب');
  assert.equal(routeCommand('ابحث عن مدارس').slots.governorate, undefined);
  assert.equal(routeCommand('حلل مدرسة عدنان').slots.governorate, undefined);
  assert.equal(routeCommand('اعرض المدارس في إب').slots.governorate, 'إب');
  assert.equal(routeCommand('اعرض مدارس بإب').slots.governorate, 'إب');
});

test('المحافظة تُعاد باسمها الموحّد كما هو مخزّن في قاعدة البيانات', () => {
  for (const g of YEMEN_GOVERNORATES) {
    assert.equal(routeCommand(`اعرض المدارس في ${g}`).slots.governorate, g);
    assert.equal(routeCommand(`اعرض المدارس في ${normalizeArabic(g)}`).slots.governorate, g);
  }
  assert.equal(routeCommand('اعرض المدارس بالحديدة').slots.governorate, 'الحديدة');
  assert.equal(routeCommand('اعرض المدارس للحديدة').slots.governorate, 'الحديدة');
});

test('اسم المحافظة لا يصبح شرطًا على اسم المؤسسة عند الاستعراض', () => {
  for (const g of YEMEN_GOVERNORATES) {
    assert.equal(routeCommand(`اعرض المدارس في ${g}`).slots.keyword, undefined, g);
  }
  assert.equal(routeCommand('ابحث عن مدرسة النور في صنعاء').slots.keyword, 'النور');
});

test('اسم المؤسسة الذي هو اسم محافظة يبقى قابلًا للتحليل', () => {
  assert.equal(routeCommand('حلل جامعة صنعاء').slots.keyword, 'صنعاء');
});

test('قناة التواصل ليست اسم مؤسسة', () => {
  for (const t of ['اكتب رسالة واتساب لمدرسة النور', 'اكتب رسالة لمدرسة النور عبر الواتساب', 'اكتب رسالة بالواتساب لمدرسة النور']) {
    const r = routeCommand(t);
    assert.equal(r.intent, 'draft', t);
    assert.equal(r.slots.keyword, 'النور', t);
    assert.equal(r.slots.governorate, undefined, t);
  }
});

test('التحية ليست طلب تقرير، و«كم» المستقلة تبقى طلب تقرير', () => {
  assert.equal(routeCommand('السلام عليكم').intent, 'help');
  assert.equal(routeCommand('السلام عليكم ورحمة الله وبركاته').intent, 'help');
  assert.equal(routeCommand('كم مدرسة لدينا؟').intent, 'report');
  assert.equal(routeCommand('وكم مدرسة في عدن').intent, 'report');
});
