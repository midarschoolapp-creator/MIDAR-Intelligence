import { getCloudflareContext } from '@opennextjs/cloudflare';

interface BrowserBinding {
  quickAction(action: 'content', options: Record<string, unknown>): Promise<Response>;
}

/**
 * فتح الصفحات التي تعمل ببرنامج (JavaScript) عبر متصفح Cloudflare.
 * يعيد undefined إذا لم يكن ربط المتصفح (BROWSER) متاحًا (مثل التشغيل المحلي).
 */
export function getRenderHtml(): ((url: string) => Promise<string | null>) | undefined {
  let env: unknown;
  try {
    env = getCloudflareContext().env;
  } catch {
    return undefined;
  }
  const browser = (env as { BROWSER?: BrowserBinding }).BROWSER;
  if (!browser || typeof browser.quickAction !== 'function') return undefined;
  return async (url: string): Promise<string | null> => {
    try {
      const res = await browser.quickAction('content', {
        url,
        gotoOptions: { waitUntil: 'networkidle2', timeout: 20000 },
        rejectResourceTypes: ['image', 'media', 'font'],
      });
      if (!res.ok) return null;
      const html = await res.text();
      return html.length > 0 ? html : null;
    } catch {
      return null;
    }
  };
}
