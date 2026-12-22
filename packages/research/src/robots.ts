/**
 * فحص robots.txt لكل نطاق (مع تخزين مؤقت) قبل فتح أي صفحة.
 * 404 يعني السماح. تعذر قراءة الملف أو منع المسار يعني عدم الجلب.
 */

import { isAllowedByRobots, parseRobots, USER_AGENT, type RobotsRules } from '@madar/sources';

export type RobotsDecision = 'allowed' | 'disallowed' | 'unreachable';

export interface RobotsChecker {
  check(url: string): Promise<RobotsDecision>;
}

export function createRobotsChecker(fetchImpl: typeof fetch = fetch, timeoutMs = 5000): RobotsChecker {
  const cache = new Map<string, RobotsRules | 'blocked'>();
  const pending = new Map<string, Promise<RobotsRules | 'blocked'>>();

  const load = async (origin: string): Promise<RobotsRules | 'blocked'> => {
    try {
      const res = await fetchImpl(`${origin}/robots.txt`, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'text/plain' },
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 404 || res.status === 410) return { allow: [], disallow: [] };
      if (!res.ok) return 'blocked';
      const text = (await res.text()).slice(0, 200_000);
      return parseRobots(text);
    } catch {
      return 'blocked';
    }
  };

  return {
    async check(url: string): Promise<RobotsDecision> {
      let origin: string;
      let pathname: string;
      try {
        const u = new URL(url);
        origin = u.origin;
        pathname = u.pathname + u.search;
      } catch {
        return 'disallowed';
      }
      let rules = cache.get(origin);
      if (rules === undefined) {
        let p = pending.get(origin);
        if (!p) {
          p = load(origin);
          pending.set(origin, p);
        }
        rules = await p;
        cache.set(origin, rules);
        pending.delete(origin);
      }
      if (rules === 'blocked') return 'unreachable';
      return isAllowedByRobots(rules, pathname) ? 'allowed' : 'disallowed';
    },
  };
}
