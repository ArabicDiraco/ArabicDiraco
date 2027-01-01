import { ArabicDiracoClient, type PublicNavigation, type Site } from '@arabicdiraco/sdk';
import { siteUrl } from './authenticSession';
import { cached } from './fastCache';

/** CMS site key managed under Diraco Admin > Websites > Telebey Website (/sites/telebey). */
export const SITE_KEY = (process.env.TELEBEY_SITE_KEY || 'telebey').trim();

const CMS_TIMEOUT_MS = 1_500;
const CMS_FRESH_MS = 60_000;
const CMS_STALE_MS = 10 * 60_000;

/** Arabic Diraco's own site. Empty on a live site that wasn't told its address, so nobody gets a link to localhost. */
export function diracoWebUrl(): string {
  return (process.env.PUBLIC_DIRACO_URL || (siteUrl().startsWith('https://') ? '' : 'http://localhost:3000')).trim().replace(/\/+$/, '');
}

export function diracoApiUrl(): string {
  return (
    process.env.INTERNAL_ARABICDIRACO_API_URL ||
    process.env.PUBLIC_ARABICDIRACO_API_URL ||
    'http://localhost:5000'
  ).replace(/\/+$/, '');
}

function withTimeout(fetchImpl: typeof fetch): typeof fetch {
  return (input, init) => {
    const signal = init?.signal ?? AbortSignal.timeout(CMS_TIMEOUT_MS);
    return fetchImpl(input, { ...init, signal });
  };
}

export function cmsClient(fetchImpl: typeof fetch): ArabicDiracoClient {
  return new ArabicDiracoClient({ baseUrl: diracoApiUrl(), customFetch: withTimeout(fetchImpl) });
}

export async function loadCmsSite(fetchImpl: typeof fetch): Promise<Site | null> {
  const key = `cms:site:${diracoApiUrl()}:${SITE_KEY}`;
  return cached(
    key,
    CMS_FRESH_MS,
    async () => {
      try {
        return await cmsClient(fetchImpl).getSite(SITE_KEY);
      } catch {
        return null;
      }
    },
    CMS_STALE_MS
  );
}

export async function loadSharedNavigation(fetchImpl: typeof fetch): Promise<PublicNavigation | null> {
  const api = diracoApiUrl();
  const key = `cms:nav:${api}:main:en`;
  return cached(
    key,
    CMS_FRESH_MS,
    async () => {
      try {
        const res = await fetchImpl(`${api}/api/v1/navigation/public?site=main&lang=en`, {
          headers: { accept: 'application/json' },
          signal: AbortSignal.timeout(CMS_TIMEOUT_MS)
        });
        if (!res.ok) return null;
        const body = (await res.json()) as PublicNavigation;
        return Array.isArray(body?.header) && Array.isArray(body?.footer) ? body : null;
      } catch {
        return null;
      }
    },
    CMS_STALE_MS
  );
}
