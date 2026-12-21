'use client';

import { useEffect, useRef, useState } from 'react';

export interface UiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

const SUGGESTIONS = [
  'أعطني تقريرًا عن وضع البيانات',
  'اعرض المدارس في صنعاء',
  'تحقق من البيانات المكررة',
  'حلل مدرسة النور',
  'اكتب رسالة لمدرسة النور',
];

export default function Chat({
  initialConversationId,
  initialMessages,
}: {
  initialConversationId: string | null;
  initialMessages: UiMessage[];
}) {
  const [conversationId, setConversationId] = useState<string | null>(initialConversationId);
  const [items, setItems] = useState<UiMessage[]>(initialMessages);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [items, sending]);

  async function send(textToSend?: string) {
    const text = (textToSend ?? input).trim();
    if (!text || sending) return;
    setError(null);
    setSending(true);
    setInput('');

    const tempId = `local-${Date.now()}`;
    setItems((prev) => [...prev, { id: tempId, role: 'user', content: text }]);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, conversationId }),
      });
      const data = (await res.json()) as {
        conversationId?: string;
        answer?: string;
        message?: string;
      };
      if (!res.ok || !data.answer) {
        setError(data.message ?? 'تعذر تنفيذ الأمر الآن. حاول مرة أخرى.');
        return;
      }
      if (data.conversationId) setConversationId(data.conversationId);
      setItems((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', content: data.answer! }]);
    } catch {
      setError('تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border border-black/5 bg-white p-4">
        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-500">
            اكتب أمرك بالعربية في الأسفل. مثال: «أعطني تقريرًا عن وضع البيانات».
          </p>
        ) : (
          <ul className="space-y-4">
            {items.map((m) => (
              <li key={m.id} className={m.role === 'user' ? 'flex justify-start' : 'flex justify-end'}>
                <div
                  className={
                    m.role === 'user'
                      ? 'max-w-[90%] rounded-2xl bg-brand-600 px-4 py-3 text-sm leading-6 whitespace-pre-wrap text-white'
                      : 'max-w-[95%] rounded-2xl border border-black/5 bg-surface px-4 py-3 text-sm leading-6 whitespace-pre-wrap text-ink-900'
                  }
                >
                  {m.content}
                </div>
              </li>
            ))}
          </ul>
        )}
        {sending ? <p className="mt-3 text-xs text-ink-500">جارٍ التنفيذ…</p> : null}
        <div ref={endRef} />
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            disabled={sending}
            onClick={() => send(s)}
            className="rounded-full border border-brand-100 bg-brand-50 px-4 py-2 text-[13px] text-brand-700 transition hover:bg-brand-100ion hover:bg-brand-100 disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="flex items-end gap-2 rounded-2xl border border-black/5 bg-white p-3"
      >
        <label htmlFor="brain-input" className="sr-only">
          أمرك
        </label>
        <textarea
          id="brain-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
          rows={2}
          maxLength={2000}
          placeholder="اكتب أمرك هنا…"
          className="min-h-[48px] flex-1 resize-none rounded-lg border border-black/10 bg-white px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
        />
        <button
          type="submit"
          disabled={sending || input.trim().length === 0}
          className="rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50"
        >
          إرسال
        </button>
      </form>
    </div>
  );
}
