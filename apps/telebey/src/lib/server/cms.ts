import { ArabicDiracoClient, type PublicNavigation, type Site } from '@arabicdiraco/sdk';

/** CMS site key managed under Diraco Admin > Websites > Telebey Website (/sites/telebey). */
export const SITE_KEY = (process.env.TELEBEY_SITE_KEY || 'telebey').trim();

export function diracoWebUrl(): string {
  return (process.env.PUBLIC_DIRACO_URL || 'http://localhost:3000').trim().replace(/\/+$/, '');
}

export function diracoApiUrl(): string {
  return (
    process.env.INTERNAL_ARABICDIRACO_API_URL ||
    process.env.PUBLIC_ARABICDIRACO_API_URL ||
    'http://localhost:5000'
  ).replace(/\/+$/, '');
}

export function cmsClient(fetchImpl: typeof fetch): ArabicDiracoClient {
  return new ArabicDiracoClient({ baseUrl: diracoApiUrl(), customFetch: fetchImpl });
}

export async function loadCmsSite(fetchImpl: typeof fetch): Promise<Site | null> {
  try {
    return await cmsClient(fetchImpl).getSite(SITE_KEY);
  } catch {
    return null;
  }
}

export async function loadSharedNavigation(fetchImpl: typeof fetch): Promise<PublicNavigation | null> {
  try {
    const res = await fetchImpl(`${diracoApiUrl()}/api/v1/navigation/public?site=main&lang=en`, {
      headers: { accept: 'application/json' }
    });
    if (!res.ok) return null;
    const body = (await res.json()) as PublicNavigation;
    return Array.isArray(body?.header) && Array.isArray(body?.footer) ? body : null;
  } catch {
    return null;
  }
}
