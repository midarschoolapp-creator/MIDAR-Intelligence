'use client';

import { useMemo, useState } from 'react';
import { YEMEN_MAP_VIEWBOX, YEMEN_REGIONS } from '@/lib/yemen-map';

const FILLS = ['#f3f1ea', '#c9e7e5', '#9fcfcb', '#12a39b', '#0b7a75'] as const;
const FILL_LABELS = ['بلا مؤسسات', 'أقل', 'متوسط', 'مرتفع', 'الأعلى'];

/** إزاحة تسمية (الاسم + العدد) عن مركز المحافظة لتفادي التراكب. */
const LABEL_OFFSET: Record<string, [number, number]> = {
  '‘Adan Governorate': [0.15, 0.78],
  'Sanʿaʾ': [-1.25, -0.85],
  'Sanʿaʾ Governorate': [2.05, 0.35],
};

export default function YemenMap({ counts }: { counts: Record<string, number> }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);

  const { max, step, total, list, unassigned } = useMemo(() => {
    const known = YEMEN_REGIONS.map((r) => counts[r.nameAr] ?? 0);
    const m = Math.max(0, ...known);
    const un = counts['غير محدد'] ?? 0;
    const sum = YEMEN_REGIONS.reduce((acc, r) => acc + (counts[r.nameAr] ?? 0), 0) + un;
    const s = Math.max(1, Math.ceil(m / 4));
    const sorted = [...YEMEN_REGIONS]
      .map((r) => ({ id: r.id, nameAr: r.nameAr, n: counts[r.nameAr] ?? 0 }))
      .sort((a, b) => b.n - a.n || a.nameAr.localeCompare(b.nameAr, 'ar'));
    return { max: m, step: s, total: sum, list: sorted, unassigned: un };
  }, [counts]);

  const bucket = (n: number) => (n <= 0 ? 0 : Math.min(4, Math.ceil(n / step)));
  const activeId = hovered ?? selected;
  const active = activeId ? YEMEN_REGIONS.find((r) => r.id === activeId) : null;
  const activeCount = active ? counts[active.nameAr] ?? 0 : 0;

  const legend: Array<[number, string]> = [
    [0, '0'],
    [1, `1-${step}`],
    [2, `${step + 1}-${step * 2}`],
    [3, `${step * 2 + 1}-${step * 3}`],
    [4, `${step * 3 + 1}+`],
  ];

  return (
    <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
      <div>
        <div className="relative overflow-hidden rounded-xl border border-line bg-[#f6f8f7]">
          <svg
            viewBox={YEMEN_MAP_VIEWBOX}
            className="h-auto max-h-[520px] w-full"
            role="img"
            aria-label="خريطة محافظات اليمن مع عدد المؤسسات المسجلة في كل محافظة"
          >
            <g>
              {YEMEN_REGIONS.map((r) => {
                const n = counts[r.nameAr] ?? 0;
                const b = bucket(n);
                const isActive = activeId === r.id;
                const isSelected = selected === r.id;
                return (
                  <path
                    key={r.id}
                    d={r.d}
                    fill={FILLS[b]}
                    stroke={isActive ? '#0f1a38' : isSelected ? '#0b7a75' : '#ffffff'}
                    strokeWidth={isActive ? 0.07 : 0.035}
                    strokeLinejoin="round"
                    className="cursor-pointer outline-none transition-[fill,stroke] duration-150 hover:opacity-90 focus-visible:stroke-brand-700"
                    role="button"
                    tabIndex={0}
                    aria-label={`${r.nameAr}: ${n} مؤسسة`}
                    onMouseEnter={() => setHovered(r.id)}
                    onMouseLeave={() => setHovered((h) => (h === r.id ? null : h))}
                    onFocus={() => setHovered(r.id)}
                    onBlur={() => setHovered((h) => (h === r.id ? null : h))}
                    onClick={() => setSelected((s) => (s === r.id ? null : r.id))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelected((s) => (s === r.id ? null : r.id));
                      }
                    }}
                  />
                );
              })}
            </g>
            {/* نقاط المحافظات التي فيها مؤسسات مع الاسم والعدد */}
            {YEMEN_REGIONS.map((r) => {
              const n = counts[r.nameAr] ?? 0;
              if (n <= 0) return null;
              const b = bucket(n);
              const [dx, dy] = LABEL_OFFSET[r.id] ?? [0, -0.55];
              return (
                <g key={`dot-${r.id}`} className="pointer-events-none">
                  <circle cx={r.cx} cy={r.cy} r={0.3} fill="#ffffff" opacity={0.95} />
                  <circle cx={r.cx} cy={r.cy} r={0.22} fill={b >= 3 ? '#0b7a75' : '#12a39b'} stroke="#ffffff" strokeWidth={0.04} />
                  <text
                    x={r.cx + dx}
                    y={r.cy + dy}
                    textAnchor="middle"
                    fontSize={0.36}
                    fontWeight={700}
                    fill="#0f1a38"
                    stroke="#ffffff"
                    strokeWidth={0.12}
                    paintOrder="stroke"
                    style={{ fontFamily: 'inherit', direction: 'rtl' }}
                  >
                    {r.nameAr} {n}
                  </text>
                </g>
              );
            })}
          </svg>

          {active ? (
            <div className="pointer-events-none absolute end-3 top-3 max-w-[70%] rounded-lg border border-black/5 bg-white/95 px-3 py-2 text-xs shadow-sm">
              <div className="font-bold text-ink-900">{active.nameAr}</div>
              <div className="mt-0.5 text-ink-500">
                {activeCount > 0 ? `${activeCount} مؤسسة حقيقية مسجلة` : 'لا توجد مؤسسات مسجلة بعد'}
              </div>
            </div>
          ) : null}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-ink-500">
          <span className="font-medium text-ink-700">عدد المؤسسات:</span>
          {legend.map(([b, label]) => (
            <span key={b} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-3 w-4 rounded-sm border border-black/10"
                style={{ background: FILLS[b] }}
                title={FILL_LABELS[b]}
              />
              <span dir="ltr">{label}</span>
            </span>
          ))}
          <span className="ms-auto">الحدود: geoBoundaries (CC BY 4.0) — بلا طلبات خارجية وقت التشغيل</span>
        </div>
        <p className="mt-2 text-[11px] leading-5 text-ink-500">
          اضغط على أي محافظة (أو اخترها من القائمة) لعرض عدد المؤسسات والانتقال إلى قائمتها. اللون يعكس عدد المؤسسات
          الحقيقية المسجلة فقط؛ المحافظات الفاتحة تعني «لا توجد بيانات مجمعة بعد» وليس «لا توجد مؤسسات».
        </p>
      </div>

      <div className="flex min-w-0 flex-col">
        <div className="rounded-xl border border-black/5 bg-surface p-4 text-xs">
          {active ? (
            <div>
              <div className="text-base font-bold text-ink-900">{active.nameAr}</div>
              <div className="mt-1 text-ink-700">
                {activeCount > 0
                  ? `${activeCount} مؤسسة من أصل ${total > 0 ? total : 0} (${
                      total > 0 ? Math.round((activeCount / total) * 100) : 0
                    }%)`
                  : 'لا توجد مؤسسات حقيقية مسجلة في هذه المحافظة.'}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {activeCount > 0 ? (
                  <a
                    href={`/dashboard/institutions?governorate=${encodeURIComponent(active.nameAr)}`}
                    className="rounded-lg bg-brand-600 px-3 py-1.5 font-semibold text-white hover:bg-brand-700"
                  >
                    عرض المؤسسات ({activeCount}) ←
                  </a>
                ) : null}
                {selected ? (
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="rounded-lg border border-black/10 px-3 py-1.5 text-ink-700 hover:bg-black/5"
                  >
                    إلغاء التحديد
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            <p className="leading-6 text-ink-500">
              مرّر المؤشر أو اضغط على محافظة في الخريطة لعرض تفاصيلها. إجمالي المؤسسات الحقيقية على الخريطة:{' '}
              <strong className="text-ink-900">{total}</strong>
              {unassigned > 0 ? ` (+${unassigned} بلا محافظة محددة)` : ''}.
            </p>
          )}
        </div>

        <div className="mt-3 flex-1 space-y-1 pe-1 lg:max-h-64 lg:overflow-y-auto" role="list" aria-label="المحافظات حسب عدد المؤسسات">
          {list.map((g) => {
            const isActive = activeId === g.id;
            const isSelected = selected === g.id;
            return (
              <button
                key={g.id}
                type="button"
                role="listitem"
                onClick={() => setSelected((s) => (s === g.id ? null : g.id))}
                onMouseEnter={() => setHovered(g.id)}
                onMouseLeave={() => setHovered((h) => (h === g.id ? null : h))}
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[13px] transition ${
                  isActive || isSelected ? 'bg-brand-50 text-brand-700' : 'text-ink-700 hover:bg-black/5'
                }`}
              >
                <span
                  className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-black/10"
                  style={{ background: FILLS[bucket(g.n)] }}
                />
                <span className="flex-1 truncate">{g.nameAr}</span>
                <span className="w-8 text-left font-semibold tabular-nums">{g.n}</span>
              </button>
            );
          })}
        </div>
        {unassigned > 0 ? (
          <p className="mt-2 text-[11px] text-ink-500">+{unassigned} مؤسسة بلا محافظة محددة في البيانات.</p>
        ) : null}
      </div>
    </div>
  );
}
