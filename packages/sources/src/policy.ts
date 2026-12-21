/**
 * سياسة الجلب: معرّف واضح، فحص robots.txt، وحد معدل الطلبات.
 * لا نتجاوز أي حماية أو تسجيل دخول، ولا نجلب HTML آليًا من مصدر يمنعه robots أو شروطه.
 */

export const USER_AGENT =
  'MadarIntelligence/0.4 (+https://madar-intelligence.schoolmidar.workers.dev; contact: schoolmidar@gmail.com)';

export interface RobotsRules {
  allow: string[];
  disallow: string[];
}

/** محلل مبسّط لملف robots.txt: يجمع قواعد المجموعات المنطبقة على `*` أو على اسم روبوتنا. */
export function parseRobots(text: string, agent = 'madarintelligence'): RobotsRules {
  const allow: string[] = [];
  const disallow: string[] = [];
  let groupAgents: string[] = [];
  let applies = false;
  let inRules = false;

  const flushGroup = () => {
    if (groupAgents.length === 0) return;
    applies = groupAgents.some((a) => a === '*' || a === agent);
    groupAgents = [];
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();

    if (key === 'user-agent') {
      if (inRules) {
        // بداية مجموعة جديدة بعد قواعد المجموعة السابقة.
        groupAgents = [];
        applies = false;
        inRules = false;
      }
      groupAgents.push(value.toLowerCase());
      continue;
    }

    if (key === 'allow' || key === 'disallow') {
      if (!inRules) {
        flushGroup();
        inRules = true;
      }
      if (!applies || !value) continue;
      if (key === 'allow') allow.push(value);
      else disallow.push(value);
    } else {
      inRules = true;
    }
  }
  return { allow, disallow };
}

function patternMatches(pattern: string, path: string): number {
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\\\$$/, '$');
  return new RegExp(`^${escaped}`).test(path) ? pattern.replace(/[*$]/g, '').length : -1;
}

/** قاعدة أطول نمط مطابق تحكم؛ وعند التساوي يفوز Allow. */
export function isAllowedByRobots(rules: RobotsRules, path: string): boolean {
  let bestAllow = -1;
  let bestDisallow = -1;
  for (const p of rules.allow) bestAllow = Math.max(bestAllow, patternMatches(p, path));
  for (const p of rules.disallow) bestDisallow = Math.max(bestDisallow, patternMatches(p, path));
  if (bestDisallow < 0 && bestAllow < 0) return true;
  return bestAllow >= bestDisallow;
}

export class RobotsDisallowedError extends Error {
  constructor(public readonly url: string) {
    super(`ROBOTS_DISALLOWED: ${url}`);
    this.name = 'RobotsDisallowedError';
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** يفحص robots.txt للموقع قبل جلب HTML. 404 يعني السماح. أي خطأ آخر يعني المنع احتياطًا. */
export async function assertRobotsAllows(url: string, fetchImpl: FetchLike = fetch): Promise<void> {
  const target = new URL(url);
  const robotsUrl = `${target.origin}/robots.txt`;
  let res: Response;
  try {
    res = await fetchImpl(robotsUrl, { headers: { 'User-Agent': USER_AGENT } });
  } catch {
    throw new RobotsDisallowedError(url);
  }
  if (res.status === 404 || res.status === 410) return;
  if (!res.ok) throw new RobotsDisallowedError(url);
  const text = await res.text();
  const rules = parseRobots(text);
  if (!isAllowedByRobots(rules, target.pathname + target.search)) {
    throw new RobotsDisallowedError(url);
  }
}

/** حد معدل بسيط داخل نفس العامل: يمنع إرسال أكثر من N طلب في الدقيقة لنفس النطاق. */
const requestLog = new Map<string, number[]>();

export async function waitForRateLimit(
  host: string,
  perMinute: number,
  sleepFn?: (ms: number) => Promise<void>,
): Promise<void> {
  const windowMs = 60_000;
  const limit = Math.max(1, perMinute);
  const now = Date.now();
  const stamps = (requestLog.get(host) ?? []).filter((t) => now - t < windowMs);
  if (stamps.length >= limit) {
    const waitMs = windowMs - (now - stamps[0]) + 50;
    if (sleepFn) await sleepFn(waitMs);
    else await new Promise((resolve) => setTimeout(resolve, Math.min(waitMs, 2000)));
  }
  requestLog.set(
    host,
    [...(requestLog.get(host) ?? []).filter((t) => Date.now() - t < windowMs), Date.now()],
  );
}

/** طلب GET مع ترويسة تعريف ومهلة زمنية. */
export async function fetchPolite(
  url: string,
  options: { checkRobots?: boolean; timeoutMs?: number; fetchImpl?: FetchLike } = {},
): Promise<Response> {
  const fetchImpl = options.fetchImpl ?? fetch;
  if (options.checkRobots) {
    await assertRobotsAllows(url, fetchImpl);
  }
  return fetchImpl(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: '*/*' },
    signal: AbortSignal.timeout(options.timeoutMs ?? 30_000),
  });
}
