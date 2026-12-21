'use client';

import { useState } from 'react';

export interface PanelAdapter {
  id: string;
  name: string;
  coverageNote: string;
}

interface RunResult {
  runId: string;
  adapterId: string;
  governorate: string;
  counts: {
    seen: number;
    taken: number;
    created: number;
    merged: number;
    needsReview: number;
    skipped: number;
    assertionsCreated: number;
    assertionsVerified: number;
    conflicts: number;
  };
  coverageNote: string;
}

interface Preview {
  columns: string[];
  total: number;
  skippedNoName: number;
  sample: Array<{ name: string; governorate: string | null; district: string | null; type: string | null }>;
}

function SummaryCard({ result }: { result: RunResult }) {
  const c = result.counts;
  const rows: Array<[string, number]> = [
    ['قرأها المحول في المصدر', c.seen],
    ['أُدخلت في هذا التشغيل', c.taken],
    ['مؤسسات جديدة', c.created],
    ['دُمجت مع قائمة', c.merged],
    ['تحتاج مراجعة (تشابه أسماء)', c.needsReview],
    ['تُخطّيت (مكررة سابقًا)', c.skipped],
    ['أدلة جديدة', c.assertionsCreated],
    ['أدلة صارت موثّقة (مصدران يتفقان)', c.assertionsVerified],
    ['تعارضات تحتاج مراجعة', c.conflicts],
  ];
  return (
    <div className="mt-4 space-y-3 rounded-xl border border-brand-100 bg-brand-50 p-4 text-sm">
      <p className="font-semibold text-brand-700">
        تم التشغيل: {result.governorate} — {c.taken} سجلًا دخلت محرك التحقق.
      </p>
      <ul className="grid gap-1 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <li key={label} className="flex items-center justify-between gap-3 rounded-lg bg-white/70 px-3 py-1.5 text-ink-700">
            <span>{label}</span>
            <span className="font-bold text-ink-900">{value}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs leading-6 text-ink-500">{result.coverageNote}</p>
    </div>
  );
}

export default function SourcesPanel({
  adapters,
  governorates,
}: {
  adapters: PanelAdapter[];
  governorates: string[];
}) {
  const [adapterId, setAdapterId] = useState(adapters[0]?.id ?? '');
  const [governorate, setGovernorate] = useState(governorates[0] ?? '');
  const [district, setDistrict] = useState('');
  const [limit, setLimit] = useState(50);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [runResult, setRunResult] = useState<RunResult | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [uploadGov, setUploadGov] = useState(governorates[0] ?? '');
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [uploadResult, setUploadResult] = useState<RunResult | null>(null);

  async function runAdapter(e: React.FormEvent) {
    e.preventDefault();
    if (running) return;
    setRunning(true);
    setRunError(null);
    setRunResult(null);
    try {
      const res = await fetch('/api/sources/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adapterId, governorate, district: district.trim() || undefined, limit }),
      });
      const data = (await res.json()) as { result?: RunResult; message?: string };
      if (!res.ok || !data.result) {
        setRunError(data.message ?? 'تعذر تشغيل المصدر.');
        return;
      }
      setRunResult(data.result);
    } catch {
      setRunError('تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى.');
    } finally {
      setRunning(false);
    }
  }

  async function upload(dryRun: boolean) {
    if (uploadBusy) return;
    if (!file) {
      setUploadError('اختر ملف CSV أو XLSX أولًا.');
      return;
    }
    setUploadBusy(true);
    setUploadError(null);
    if (!dryRun) setUploadResult(null);
    try {
      const form = new FormData();
      form.set('file', file);
      form.set('governorate', uploadGov);
      form.set('dryRun', dryRun ? 'true' : 'false');
      const res = await fetch('/api/sources/upload', { method: 'POST', body: form });
      const data = (await res.json()) as {
        preview?: Preview;
        result?: RunResult;
        message?: string;
      };
      if (!res.ok) {
        if (data.preview) setPreview(data.preview);
        setUploadError(data.message ?? 'تعذر قراءة الملف.');
        return;
      }
      if (data.preview) setPreview(data.preview);
      if (data.result) setUploadResult(data.result);
    } catch {
      setUploadError('تعذر الاتصال بالخادم. حاول مرة أخرى.');
    } finally {
      setUploadBusy(false);
    }
  }

  const selectedAdapter = adapters.find((a) => a.id === adapterId);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-black/5 bg-white p-5">
        <h2 className="text-lg font-bold text-ink-900">تشغيل مصدر آلي</h2>
        <p className="mt-1 text-xs leading-6 text-ink-500">
          كل تشغيل يقتصر على محافظة واحدة ويحدّد سقفًا للسجلات. المصادر الرسمية تُطلب باحترام حدود المعدل،
          ولا نتجاوز أي حماية أو تسجيل دخول.
        </p>
        <form onSubmit={runAdapter} className="mt-4 space-y-4" noValidate>
          <div>
            <label htmlFor="adapter" className="mb-1.5 block text-sm font-medium text-ink-700">
              المصدر
            </label>
            <select
              id="adapter"
              value={adapterId}
              onChange={(e) => setAdapterId(e.target.value)}
              className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-500"
            >
              {adapters.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            {selectedAdapter ? (
              <p className="mt-1.5 text-xs leading-5 text-ink-500">{selectedAdapter.coverageNote}</p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="gov" className="mb-1.5 block text-sm font-medium text-ink-700">
                المحافظة
              </label>
              <select
                id="gov"
                value={governorate}
                onChange={(e) => setGovernorate(e.target.value)}
                className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-500"
              >
                {governorates.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="limit" className="mb-1.5 block text-sm font-medium text-ink-700">
                الحد الأقصى للسجلات (1–200)
              </label>
              <input
                id="limit"
                type="number"
                min={1}
                max={200}
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="district" className="mb-1.5 block text-sm font-medium text-ink-700">
              المديرية (اختياري)
            </label>
            <input
              id="district"
              type="text"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder="مثال: Bani Hushaysh (أسماء مديريات HDX بالإنجليزية)"
              className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-500"
            />
          </div>

          <button
            type="submit"
            disabled={running || !adapterId || !governorate}
            className="rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50"
          >
            {running ? 'جارٍ الجلب والتحقق…' : 'تشغيل المصدر'}
          </button>
        </form>

        {runError ? (
          <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {runError}
          </p>
        ) : null}
        {runResult ? <SummaryCard result={runResult} /> : null}
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-5">
        <h2 className="text-lg font-bold text-ink-900">استيراد ملف يدوي (CSV / XLSX)</h2>
        <p className="mt-1 text-xs leading-6 text-ink-500">
          الصف الأول رؤوس أعمدة. الأعمدة المدعومة: الاسم (إلزامي)، المحافظة، المديرية، النوع، العنوان، الهاتف،
          البريد، الموقع، خط العرض، خط الطول. جرّب «معاينة» أولًا قبل الاستيراد. الحد 200 صف و2 ميجابايت.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void upload(false);
          }}
          className="mt-4 space-y-4"
        >
          <div>
            <label htmlFor="csv-file" className="mb-1.5 block text-sm font-medium text-ink-700">
              الملف
            </label>
            <input
              id="csv-file"
              type="file"
              accept=".csv,.tsv,.txt,.xlsx"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPreview(null);
                setUploadError(null);
              }}
              className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm text-ink-700 file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-brand-700"
            />
          </div>
          <div>
            <label htmlFor="upload-gov" className="mb-1.5 block text-sm font-medium text-ink-700">
              المحافظة (تُستخدم للصفوف التي بلا محافظة، ولا يُستورد غير صفوفها)
            </label>
            <select
              id="upload-gov"
              value={uploadGov}
              onChange={(e) => setUploadGov(e.target.value)}
              className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-500"
            >
              {governorates.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void upload(true)}
              disabled={uploadBusy || !file}
              className="rounded-lg border border-brand-100 bg-brand-50 px-4 py-2.5 text-sm font-semibold text-brand-700 transition hover:bg-brand-100 disabled:opacity-50"
            >
              {uploadBusy ? 'جارٍ القراءة…' : 'معاينة فقط'}
            </button>
            <button
              type="submit"
              disabled={uploadBusy || !file}
              className="rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50"
            >
              استيراد الملف
            </button>
          </div>
        </form>

        {uploadError ? (
          <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {uploadError}
          </p>
        ) : null}

        {preview ? (
          <div className="mt-4 rounded-xl border border-black/5 bg-surface p-4 text-sm">
            <p className="font-semibold text-ink-900">
              معاينة الملف: {preview.total} صفًا باسم مؤسسة
              {preview.skippedNoName > 0 ? ` (وتُخطّي ${preview.skippedNoName} بلا اسم)` : ''}
            </p>
            <p className="mt-1 text-xs text-ink-500">
              الأعمدة المكتشفة: {preview.columns.length > 0 ? preview.columns.join('، ') : 'لا شيء'}
            </p>
            <ul className="mt-3 space-y-1">
              {preview.sample.map((r, i) => (
                <li key={`${r.name}-${i}`} className="rounded-lg bg-white px-3 py-1.5 text-xs text-ink-700">
                  {r.name}
                  {r.governorate ? ` — ${r.governorate}` : ''}
                  {r.district ? ` — ${r.district}` : ''}
                  {r.type ? ` — ${r.type}` : ''}
                </li>
              ))}
            </ul>
            {preview.total > preview.sample.length ? (
              <p className="mt-2 text-xs text-ink-500">تُعرض أول {preview.sample.length} صفوف فقط.</p>
            ) : null}
          </div>
        ) : null}

        {uploadResult ? <SummaryCard result={uploadResult} /> : null}
      </section>
    </div>
  );
}
