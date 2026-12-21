import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFit, inferNeeds, proposeOpportunities, type FitOrgInput } from './fit';

function baseInput(overrides: Partial<FitOrgInput> = {}): FitOrgInput {
  return {
    name: 'مدرسة تجريبية',
    type: 'school',
    website: null,
    description: null,
    isSample: false,
    governorate: 'أمانة العاصمة',
    district: 'Bani Hars',
    contacts: [{ channel: 'phone', value: '777000000' }],
    factAssertions: [
      { field: 'name', status: 'verified' },
      { field: 'type', status: 'verified' },
      { field: 'governorate', status: 'unverified' },
    ],
    ...overrides,
  };
}

test('computeFit: الدرجة بين 0 و100 ومجموع الأوزان يساوي الدرجة', () => {
  for (const input of [
    baseInput(),
    baseInput({ governorate: null, contacts: [], factAssertions: [] }),
    baseInput({ isSample: true, contacts: [], governorate: null, factAssertions: [], description: null }),
    baseInput({
      contacts: [
        { channel: 'phone', value: '1' },
        { channel: 'email', value: 'a@b.co' },
      ],
      website: 'https://example.com',
      factAssertions: Array.from({ length: 10 }, (_, i) => ({ field: `f${i}`, status: 'verified' })),
    }),
  ]) {
    const fit = computeFit(input);
    assert.ok(fit.score >= 0 && fit.score <= 100, `score=${fit.score}`);
    const sum = fit.reasons.reduce((acc, r) => acc + r.weight, 0);
    assert.equal(sum, fit.score, `reasons sum ${sum} != score ${fit.score}`);
    for (const r of fit.reasons) {
      assert.ok(r.reason.length > 0);
      assert.ok(r.evidence.length > 0);
      assert.ok(r.kind === 'fact' || r.kind === 'inference');
    }
  }
});

test('computeFit: حتمي ويعطي نفس النتيجة لنفس المدخلات', () => {
  const a = computeFit(baseInput());
  const b = computeFit(baseInput());
  assert.deepEqual(a, b);
});

test('computeFit: البيانات التجريبية تُخفض الدرجة بوضوح بسبب مصرح به', () => {
  const real = computeFit(baseInput());
  const sample = computeFit(baseInput({ isSample: true }));
  assert.equal(real.score - sample.score, 30);
  assert.ok(sample.reasons.some((r) => r.code === 'sample_data'));
  assert.equal(sample.band, real.band === 'high' ? 'medium' : sample.band);
});

test('computeFit: الموقع والتواصل يزيدان الدرجة، وفقدانهما يخفضها', () => {
  const full = computeFit(baseInput());
  const bare = computeFit(baseInput({ governorate: null, contacts: [], website: null, factAssertions: [] }));
  assert.ok(full.score > bare.score);
  assert.ok(bare.reasons.some((r) => r.code === 'location_missing'));
  assert.ok(bare.reasons.some((r) => r.code === 'no_contact'));
  assert.ok(bare.reasons.some((r) => r.code === 'no_facts'));
});

test('computeFit: التعارض يُخفض الدرجة ودرجة النطاق صحيحة', () => {
  const clean = computeFit(baseInput());
  const conflicted = computeFit(
    baseInput({ factAssertions: [{ field: 'name', status: 'verified' }, { field: 'type', status: 'conflict' }] }),
  );
  assert.ok(conflicted.score < clean.score);
  assert.ok(conflicted.reasons.some((r) => r.code === 'conflicts'));
  assert.equal(computeFit(baseInput()).band, 'medium');
  assert.equal(computeFit(baseInput({ governorate: null, contacts: [], factAssertions: [] })).band, 'low');
  const high = computeFit(
    baseInput({
      contacts: [
        { channel: 'phone', value: '1' },
        { channel: 'email', value: 'a@b.co' },
      ],
      website: 'https://example.com',
      factAssertions: Array.from({ length: 4 }, (_, i) => ({ field: `f${i}`, status: 'verified' })),
    }),
  );
  assert.equal(high.band, 'high');
  assert.equal(high.bandLabel, 'ملاءمة عالية');
});

test('inferNeeds: كل النتائج استنتاجات بثقة متوسطة أو أقل وتحتوي سببًا', () => {
  for (const type of ['school', 'institute', 'university', 'other'] as const) {
    const needs = inferNeeds(baseInput({ type }));
    assert.ok(needs.length > 0);
    for (const n of needs) {
      assert.equal(n.kind, 'inference');
      assert.ok(n.confidence >= 25 && n.confidence <= 75, `confidence=${n.confidence}`);
      assert.ok(n.rationale.length > 0);
      assert.ok(n.basedOn.length > 0);
    }
  }
});

test('inferNeeds: نوع المدرسة يستنتج إدارة مدرسية، وغياب الموقع يستنتج حاجة لموقع', () => {
  const needs = inferNeeds(baseInput({ website: null }));
  assert.ok(needs.some((n) => n.code === 'school_management'));
  const site = needs.find((n) => n.code === 'website');
  assert.ok(site);
  assert.match(site!.rationale, /لا يثبت/);
  const withSite = inferNeeds(baseInput({ website: 'https://example.com' }));
  assert.ok(!withSite.some((n) => n.code === 'website'));
  assert.ok(withSite.some((n) => n.code === 'digital_presence'));
});

test('proposeOpportunities: يحوّل الاحتياجات الأعلى ثقة فقط بحد أقصى 3', () => {
  const needs = inferNeeds(baseInput());
  const proposed = proposeOpportunities(needs);
  assert.ok(proposed.length >= 1 && proposed.length <= 3);
  for (const p of proposed) assert.ok(p.confidence >= 45);
  for (let i = 1; i < proposed.length; i += 1) {
    assert.ok(proposed[i - 1].confidence >= proposed[i].confidence);
  }
});
