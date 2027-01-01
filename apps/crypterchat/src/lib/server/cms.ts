import { ArabicDiracoClient, type Site } from '@arabicdiraco/sdk';
import { siteUrl } from './authenticSession';

/** CMS site key managed under Diraco Admin > Websites > CrypterChat Website (/sites/crypterchat). */
export const SITE_KEY = (process.env.CRYPTERCHAT_SITE_KEY || 'crypterchat').trim();

export function diracoWebUrl(): string {
  return (process.env.PUBLIC_DIRACO_URL || (siteUrl().startsWith('https://') ? '' : 'http://localhost:3000'))
    .trim()
    .replace(/\/+$/, '');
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
