import { test } from 'node:test';
import assert from 'node:assert/strict';
import { investigateOrganization, mergeHits } from './crawl';
import { isRelevantSearchResult } from './queries';
import type { SearchProvider, SearchResultItem } from './types';

function htmlPage(html: string, status = 200): Response {
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

function mockFetch(routes: Record<string, () => Response>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    for (const [prefix, handler] of Object.entries(routes)) {
      if (url === prefix || url.startsWith(prefix)) return handler();
    }
    return htmlPage('<html><body>not found</body></html>', 404);
  }) as typeof fetch;
}

const allowAll = async () => 'allowed' as const;
const noWait = async () => {};

function mockSearch(items: Array<{ query: string; results: SearchResultItem[] }>): SearchProvider {
  return {
    name: 'mock_search',
    async search(query: string) {
      return items.find((i) => query.includes(i.query))?.results ?? [];
    },
  };
}

test('investigate: opens homepage, follows contact page, extracts contacts and social', async () => {
  const homepage = `<!doctype html><html><head><title>مدرسة النور الأهلية - الرئيسية</title></head><body>
    <nav><a href="/">الرئيسية</a><a href="/about-us">من نحن</a><a href="/contact-us">اتصل بنا</a></nav>
    <p>مدرسة النور الأهلية في عدن</p>
    <a href="https://www.facebook.com/alnoor.school">صفحتنا على فيسبوك</a>
    <footer><p>للتواصل: 0777111222</p></footer></body></html>`;
  const contact = `<!doctype html><html><head><title>اتصل بنا - مدرسة النور</title></head><body>
    <h1>اتصل بنا</h1>
    <p>هاتف الإدارة والقبول: 02-234567</p>
    <p>واتساب الإدارة: 0777 123 456</p>
    <a href="https://wa.me/967733222111">راسلنا واتساب</a>
    <a href="mailto:info@alnoor.edu.ye">info@alnoor.edu.ye</a>
    </body></html>`;
  const directory = `<!doctype html><html><head><title>مدرسة النور الأهلية - دليل عدن</title></head><body>
    <h2>مدرسة النور الأهلية</h2><p>هاتف: 02-234567</p><p>بريد: info@alnoor.edu.ye</p></body></html>`;
  const facebook = `<!doctype html><html><head><title>مدرسة النور الأهلية | Facebook</title>
    <meta property="og:description" content="مدرسة النور الأهلية - عدن. للتواصل واتساب 0733222111"></head><body>Facebook</body></html>`;

  const fetchImpl = mockFetch({
    'https://alnoor.edu.ye/contact-us': () => htmlPage(contact),
    'https://alnoor.edu.ye/': () => htmlPage(homepage),
    'https://www.facebook.com/alnoor.school': () => htmlPage(facebook),
    'https://aden-directory.example/dir/alnoor': () => htmlPage(directory),
  });

  const searchProvider = mockSearch([
    {
      query: 'واتساب',
      results: [
        { url: 'https://aden-directory.example/dir/alnoor', title: 'مدرسة النور الأهلية - دليل عدن', snippet: 'هاتف 02-234567' },
        { url: 'https://other-school.example/contact', title: 'مدرسة الأمل الأهلية', snippet: 'ليست هذه المدرسة' },
      ],
    },
  ]);

  const result = await investigateOrganization(
    { id: 'o1', name: 'مدرسة النور الأهلية', website: 'https://alnoor.edu.ye/', governorate: 'عدن' },
    { fetchImpl, searchProvider, robotsCheck: allowAll, wait: noWait, now: Date.now },
    { maxPages: 10, maxSocialPages: 3, maxSearchQueries: 3, maxSearchResultPages: 5, budgetMs: 10_000 },
  );

  // فتح الموقع + الصفحة الداخلية + السوشيال + صفحة دليل من نتائج البحث
  assert.ok(result.stats.homepageFetched >= 1, 'homepage opened');
  assert.ok(result.stats.internalPagesFetched >= 1, 'internal contact page opened');
  assert.ok(result.stats.socialPagesFetched >= 1, 'social page opened');
  assert.equal(result.stats.searchResultPagesFetched, 0, 'directory result page is not opened');
  assert.ok(result.stats.searchResultsIrrelevant >= 1, 'irrelevant result skipped');

  const find = (channel: string, normalized: string) =>
    result.hits.find((h) => h.channel === channel && h.normalizedValue === normalized);

  const whatsapp = find('whatsapp', '+967777123456');
  assert.ok(whatsapp, 'whatsapp number found in contact page text');
  assert.equal(whatsapp!.sourceUrl, 'https://alnoor.edu.ye/contact-us');
  assert.equal(whatsapp!.sourceKind, 'internal_page');
  assert.ok(whatsapp!.evidenceText.includes('واتساب'));

  assert.ok(find('whatsapp', '+967733222111'), 'wa.me link');
  assert.ok(find('phone', '+967777111222'), 'footer phone');
  assert.equal(find('phone', '+967777123456'), undefined, 'whatsapp number not duplicated as phone');

  const email = find('email', 'info@alnoor.edu.ye');
  assert.ok(email, 'email found');
  assert.equal(email!.status, 'single_source', 'email from official site only; directory not used as a source');

  const landline = find('phone', '+9672234567');
  assert.ok(landline);
  assert.equal(landline!.status, 'single_source', 'landline from official site only');

  const social = find('social', 'https://facebook.com/alnoor.school');
  assert.ok(social, 'social page registered as contact');
  assert.equal(social!.platform, 'facebook');

  assert.ok(['completed', 'partial'].includes(result.status));
  assert.notEqual(result.contactsStatus, 'none_found');

  for (const hit of result.hits) {
    assert.ok(hit.sourceUrl.startsWith('http'), 'every hit has source url');
    assert.ok(hit.evidenceText.length > 0, 'every hit has evidence');
  }
});

test('investigate: robots disallowed -> unreachable, not "no contacts"', async () => {
  const fetchImpl = mockFetch({});
  const result = await investigateOrganization(
    { id: 'o2', name: 'مدرسة النور', website: 'https://blocked.example/' },
    { fetchImpl, searchProvider: null, robotsCheck: async () => 'disallowed', wait: noWait, now: Date.now },
    { maxSearchQueries: 0, budgetMs: 5000 },
  );
  assert.equal(result.status, 'unreachable');
  assert.equal(result.contactsStatus, 'unreachable');
  assert.equal(result.stats.sourcesAttempted, 1);
  assert.ok(result.sources[0].status === 'robots_disallowed');
});

test('investigate: page has contact hints but no extractable contacts -> extract_failed', async () => {
  const page = `<!doctype html><html><head><title>اتصل بنا - مدرسة النور</title></head><body>
    <h1>اتصل بنا</h1><p>يرجى التواصل مع إدارة المدرسة عبر وسائل التواصل الموضحة في الصورة.</p>
    <p>هاتف - واتساب - بريد إلكتروني</p><img src="/contact.jpg" alt="بيانات التواصل"></body></html>`;
  const fetchImpl = mockFetch({ 'https://image-only.example/': () => htmlPage(page) });
  const result = await investigateOrganization(
    { id: 'o3', name: 'مدرسة النور', website: 'https://image-only.example/' },
    { fetchImpl, searchProvider: null, robotsCheck: allowAll, wait: noWait, now: Date.now },
    { maxSearchQueries: 0, budgetMs: 5000 },
  );
  assert.equal(result.status, 'extract_failed');
  assert.equal(result.contactsStatus, 'extract_failed');
});

test('investigate: no website and no search -> not_completed, never "no contacts exists"', async () => {
  const result = await investigateOrganization(
    { id: 'o4', name: 'مدرسة بلا موقع' },
    { fetchImpl: mockFetch({}), searchProvider: null, robotsCheck: allowAll, wait: noWait, now: Date.now },
    { budgetMs: 3000 },
  );
  assert.equal(result.status, 'unreachable');
  assert.equal(result.contactsStatus, 'not_completed');
  assert.equal(result.hits.length, 0);
});

test('investigate: search snippets and directory pages are not trusted as contact sources', async () => {
  const directory = `<!doctype html><html><head><title>دليل المدارس - عدن</title></head><body>
    <p>للتواصل هاتف 0777000111 بريد info@dir.example</p></body></html>`;
  const fetchImpl = mockFetch({ 'https://directory.example/school/alnoor': () => htmlPage(directory) });
  const searchProvider = mockSearch([
    {
      query: 'مدرسة النور الأهلية',
      results: [
        {
          url: 'https://directory.example/school/alnoor',
          title: 'مدرسة النور الأهلية - دليل',
          snippet: 'للتواصل هاتف 0777000111',
        },
      ],
    },
  ]);
  const result = await investigateOrganization(
    { id: 'o5', name: 'مدرسة النور الأهلية' },
    { fetchImpl, searchProvider, robotsCheck: allowAll, wait: noWait, now: Date.now },
    { maxSearchQueries: 1, maxSearchResultPages: 2, budgetMs: 5000 },
  );
  assert.equal(result.hits.filter((h) => h.channel === 'phone' || h.channel === 'email').length, 0);
  assert.equal(result.contactsStatus, 'not_completed');
});

test('isRelevantSearchResult: similar name in another city is rejected', () => {
  assert.equal(
    isRelevantSearchResult('مدارس أبجد النموذجية', {
      url: 'https://mdares.ai/sa-ar/schools/abjad-world-national-school',
      title: 'مدارس أبجد العالمية',
      snippet: 'مدارس أهلية في الرياض',
    }, { governorate: 'صنعاء' }),
    false,
  );
  assert.equal(
    isRelevantSearchResult('مدارس الموسوعة الأهلية', {
      url: 'https://www.facebook.com/almosoaaschools/',
      title: 'مدارس الموسوعة الاهلية 776777647 (@almosoaaschools)',
      snippet: '',
    }, { governorate: 'صنعاء' }),
    true,
  );
});

test('mergeHits: whatsapp wins over same phone; independent hosts verify', () => {
  const base = {
    normalizedValue: '+967777123456',
    sourceUrl: 'https://a.example/contact',
    evidenceText: 'x',
    confidence: 70,
  };
  const merged = mergeHits([
    { ...base, channel: 'phone', value: '0777123456', sourceKind: 'homepage' },
    { ...base, channel: 'whatsapp', value: '0777123456', sourceKind: 'internal_page' },
    {
      ...base,
      channel: 'phone',
      normalizedValue: '+967711111111',
      value: '0771111111',
      sourceKind: 'homepage',
      sourceUrl: 'https://a.example/',
    },
    {
      ...base,
      channel: 'phone',
      normalizedValue: '+967711111111',
      value: '0771111111',
      sourceKind: 'search_result',
      sourceUrl: 'https://b.example/listing',
    },
  ]);
  const whats = merged.find((h) => h.channel === 'whatsapp');
  assert.ok(whats);
  assert.equal(whats!.status, 'declared_whatsapp');
  assert.equal(merged.find((h) => h.channel === 'phone' && h.normalizedValue === '+967777123456'), undefined);
  const verified = merged.find((h) => h.channel === 'phone' && h.normalizedValue === '+967711111111');
  assert.ok(verified);
  assert.equal(verified!.status, 'official_verified');
  assert.equal(verified!.sourceKind, 'homepage');
});

test('investigate: JavaScript-dependent homepage is rendered with browser fallback', async () => {
  const shell = `<!doctype html><html><head><title>مدرسة النور</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>`;
  const rendered = `<!doctype html><html><head><title>مدرسة النور</title></head><body>
    <h1>مدرسة النور الأهلية</h1><p>للتواصل واتساب: 0777123456</p><a href="mailto:info@alnoor.example">راسلنا</a></body></html>`;
  const fetchImpl = mockFetch({ 'https://spa.example/': () => htmlPage(shell) });
  let called = 0;
  const result = await investigateOrganization(
    { id: 'o6', name: 'مدرسة النور الأهلية', website: 'https://spa.example/' },
    {
      fetchImpl,
      searchProvider: null,
      robotsCheck: allowAll,
      wait: noWait,
      now: Date.now,
      renderHtml: async () => {
        called += 1;
        return rendered;
      },
    },
    { maxPages: 2, budgetMs: 5000 },
  );
  assert.equal(called, 1);
  assert.equal(result.stats.renderedPages, 1);
  assert.ok(result.hits.find((h) => h.channel === 'whatsapp' && h.normalizedValue === '+967777123456'));
  assert.ok(result.hits.find((h) => h.channel === 'email' && h.value === 'info@alnoor.example'));
});
