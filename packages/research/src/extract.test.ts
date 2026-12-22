import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeCfEmail,
  detectSocialUrl,
  extractContactsFromPage,
  extractWhatsappNumber,
  normalizeDigits,
  normalizePhone,
} from './extract';

test('normalizePhone: forms of Yemeni numbers', () => {
  assert.deepEqual(normalizePhone('0777 123 456'), { value: '+967777123456', kind: 'mobile' });
  assert.deepEqual(normalizePhone('+967 777 123 456'), { value: '+967777123456', kind: 'mobile' });
  assert.deepEqual(normalizePhone('00967-777-123-456'), { value: '+967777123456', kind: 'mobile' });
  assert.deepEqual(normalizePhone('777123456'), { value: '+967777123456', kind: 'mobile' });
  assert.deepEqual(normalizePhone('٠٧٧٧١٢٣٤٥٦'), { value: '+967777123456', kind: 'mobile' });
  assert.deepEqual(normalizePhone('02-234567'), { value: '+9672234567', kind: 'landline' });
  assert.equal(normalizePhone('2024'), null);
  assert.equal(normalizePhone('000000000'), null);
  assert.equal(normalizePhone('12345678901234'), null);
});

test('normalizeDigits + whatsapp links', () => {
  assert.equal(normalizeDigits('٠١٢٣٤٥٦٧٨٩'), '0123456789');
  assert.equal(extractWhatsappNumber('https://wa.me/967733222111'), '967733222111');
  assert.equal(extractWhatsappNumber('https://api.whatsapp.com/send?phone=967733222111&text=hi'), '967733222111');
  assert.equal(extractWhatsappNumber('whatsapp://send?phone=967733222111'), '967733222111');
  assert.equal(extractWhatsappNumber('https://example.com/page'), null);
});

test('detectSocialUrl: platforms and rejects share links', () => {
  assert.equal(detectSocialUrl('https://www.facebook.com/school.page/')?.platform, 'facebook');
  assert.equal(detectSocialUrl('https://www.instagram.com/school.ye')?.platform, 'instagram');
  assert.equal(detectSocialUrl('https://www.youtube.com/@schoolye')?.platform, 'youtube');
  assert.equal(detectSocialUrl('https://www.tiktok.com/@schoolye')?.platform, 'tiktok');
  assert.equal(detectSocialUrl('https://t.me/schoolye')?.platform, 'telegram');
  assert.equal(detectSocialUrl('https://www.linkedin.com/company/school-ye')?.platform, 'linkedin');
  assert.equal(detectSocialUrl('https://maps.app.goo.gl/abc123')?.platform, 'google_maps');
  assert.equal(detectSocialUrl('https://www.facebook.com/sharer/sharer.php?u=https://example.com'), null);
  assert.equal(detectSocialUrl('https://www.youtube.com/results?search_query=x'), null);
  assert.equal(detectSocialUrl('https://example.com'), null);
});

test('extractContactsFromPage: text, tel, whatsapp, mailto, social, address with evidence', () => {
  const html = `<!doctype html><html><head><title>مدرسة النور - اتصل بنا</title>
  <meta name="description" content="مدرسة النور الأهلية في عدن"></head>
  <body>
    <nav><a href="/">الرئيسية</a><a href="/about">من نحن</a><a href="https://www.facebook.com/alnoor.school">فيسبوك</a></nav>
    <main>
      <h1>اتصل بنا</h1>
      <p>هاتف الإدارة: 02-234567</p>
      <p>جوال القبول والتسجيل: 0777 123 456</p>
      <p>واتساب: ٠٧٣٣ ٢٢٢ ١١١</p>
      <p>البريد: Info@Alnoor.example.org</p>
      <p>العنوان: عدن - المنصورة - شارع القاهرة</p>
      <a href="tel:+967712345678">اتصال مباشر</a>
      <a href="https://wa.me/967711222333">راسلنا واتساب</a>
      <a href="mailto:admission@alnoor.example.org">القبول</a>
    </main>
    <footer><p>© 2025 مدرسة النور</p></footer>
  </body></html>`;

  const result = extractContactsFromPage({ url: 'https://alnoor.example.org/contact', html, kind: 'internal_page' });
  const byChannel = (channel: string) => result.hits.filter((h) => h.channel === channel);

  const phones = byChannel('phone').map((h) => h.normalizedValue);
  assert.ok(phones.includes('+9672234567'), 'landline with hint');
  assert.ok(phones.includes('+967777123456'), 'local mobile');
  assert.ok(phones.includes('+967712345678'), 'tel link');

  const whats = byChannel('whatsapp').map((h) => h.normalizedValue);
  assert.ok(whats.includes('+967733222111'), 'arabic-digit whatsapp from text with hint');
  assert.ok(whats.includes('+967711222333'), 'wa.me link');
  assert.ok(!phones.includes('+967711222333'), 'whatsapp link number is not duplicated as plain phone');

  const emails = byChannel('email').map((h) => h.normalizedValue);
  assert.ok(emails.includes('info@alnoor.example.org'));
  assert.ok(emails.includes('admission@alnoor.example.org'));

  const socials = byChannel('social');
  assert.equal(socials.length, 1);
  assert.equal(socials[0].platform, 'facebook');

  const addresses = byChannel('address');
  assert.ok(addresses.some((a) => a.value.includes('شارع القاهرة')));

  for (const hit of result.hits) {
    assert.equal(hit.sourceUrl, 'https://alnoor.example.org/contact');
    assert.ok(hit.evidenceText.length > 0, 'each hit has evidence text');
  }
  assert.ok(result.contactHints > 0);
  assert.ok(result.links.some((l) => l.url === 'https://alnoor.example.org/about'));
});

test('extractContactsFromPage: phone list separated by dashes, cloudflare emails, script noise', () => {
  // "dbb2b5bdb49ba8b3baafb3..." نمط cfemail؛ نستخدم ترميزًا محسوبًا لـ info@school.ye
  const email = 'info@school.ye';
  const key = 0x5a;
  const encoded = [key, ...Array.from(email).map((ch) => ch.charCodeAt(0) ^ key)]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('');
  assert.equal(decodeCfEmail(encoded), email);

  const html = `<html><body>
    <p>معلومات التواصل: ‏01423825 - 01425718 - 01425720 - 776601234 للتواصل معنا</p>
    <a href="tel:‎01425718">اتصال</a>
    <a href="/cdn-cgi/l/email-protection#${encoded}">راسلنا</a>
    <script>var cfg={"timeout_ms":3600000,"contact":"schoolmidar@gmail.com","eval":"tel:999999999"};</script>
  </body></html>`;
  const result = extractContactsFromPage({ url: 'https://yms.example/', html, kind: 'homepage' });
  const phones = result.hits.filter((h) => h.channel === 'phone').map((h) => h.normalizedValue);
  assert.ok(phones.includes('+9671423825'));
  assert.ok(phones.includes('+9671425718'));
  assert.ok(phones.includes('+9671425720'));
  assert.ok(phones.includes('+967776601234'));
  const emails = result.hits.filter((h) => h.channel === 'email').map((h) => h.normalizedValue);
  assert.ok(emails.includes('info@school.ye'));
  assert.ok(!emails.includes('schoolmidar@gmail.com'), 'script JSON is not visible content');
  assert.ok(!result.hits.some((h) => h.channel === 'phone' && h.normalizedValue === '+9673600000'));
});

test('detectSocialUrl: rejects non-profile noise links', () => {
  assert.equal(detectSocialUrl('https://www.facebook.com/about'), null);
  assert.equal(detectSocialUrl('https://www.facebook.com/share_channel/?type=reshare'), null);
  assert.equal(detectSocialUrl('https://www.youtube.com/s/desktop/abc/img/favicon_32x32.png'), null);
  assert.equal(detectSocialUrl('https://www.facebook.com/login/?next=x'), null);
  assert.equal(detectSocialUrl('https://www.facebook.com/YemenModernSchools')?.platform, 'facebook');
});

test('extractContactsFromPage: ignores junk numbers and emails', () => {
  const html = `<html><body><p>السنة 2024 وعدد الطلاب 1250، آخر تحديث 2025/01/02.</p>
  <p>راسلنا: logo@2x.png و u003cscript@sentry.io</p></body></html>`;
  const result = extractContactsFromPage({ url: 'https://x.example.org', html, kind: 'homepage' });
  assert.equal(result.hits.filter((h) => h.channel === 'phone' || h.channel === 'whatsapp').length, 0);
  assert.equal(result.hits.filter((h) => h.channel === 'email').length, 0);
});
