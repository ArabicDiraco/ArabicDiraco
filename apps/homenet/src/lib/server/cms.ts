import {
  ArabicDiracoClient,
  ArabicDiracoApiError,
  type PublicNavigation,
  type Site,
  type SiteBlock,
  type SiteEntry,
  type SitePage
} from '@arabicdiraco/sdk';
import { dev } from '$app/environment';
import type { Lang } from '$lib/i18n';

/** CMS site key managed under Admin > Websites > HomeNet Website (/sites/homenet). */
export const SITE_KEY = (process.env.HOMENET_SITE_KEY || 'homenet').trim();

export function diracoWebUrl(): string {
  return (process.env.PUBLIC_DIRACO_URL || (dev ? 'http://localhost:3000' : 'https://diraco.com')).trim().replace(/\/+$/, '');
}

export function diracoApiUrl(): string {
  return (
    process.env.INTERNAL_ARABICDIRACO_API_URL ||
    process.env.PUBLIC_ARABICDIRACO_API_URL ||
    'http://localhost:5000'
  ).replace(/\/+$/, '');
}

/** The main API is another server. HomeNet also works without it, so no page waits long, or again right after a failure. */
const WAIT_MS = 2_500;
const PAUSE_MS = 20_000;
let pausedUntil = 0;

function quick(fetchImpl: typeof fetch): typeof fetch {
  return async (input, init) => {
    if (Date.now() < pausedUntil) throw new Error('The main API did not answer a moment ago.');
    try {
      return await fetchImpl(input, { ...init, signal: AbortSignal.timeout(WAIT_MS) });
    } catch (e) {
      pausedUntil = Date.now() + PAUSE_MS;
      throw e;
    }
  };
}

function cmsClient(fetchImpl: typeof fetch): ArabicDiracoClient {
  return new ArabicDiracoClient({ baseUrl: diracoApiUrl(), customFetch: quick(fetchImpl) });
}

export function isNotFound(err: unknown): boolean {
  return err instanceof ArabicDiracoApiError && err.statusCode === 404;
}

export function collectionKey(block: SiteBlock): string {
  return [block.collection, block.featuredOnly ? 'featured' : 'all', block.limit || 0].join(':');
}

export async function loadCmsSite(fetchImpl: typeof fetch, lang: Lang): Promise<Site | null> {
  try {
    return await cmsClient(fetchImpl).getSite(SITE_KEY, { lang });
  } catch {
    return null;
  }
}

export async function loadSharedNavigation(fetchImpl: typeof fetch, lang: Lang): Promise<PublicNavigation | null> {
  try {
    const res = await quick(fetchImpl)(`${diracoApiUrl()}/api/v1/navigation/public?site=main&lang=${lang}`, {
      headers: { accept: 'application/json' }
    });
    if (!res.ok) return null;
    const body = (await res.json()) as PublicNavigation;
    return Array.isArray(body?.header) && Array.isArray(body?.footer) ? body : null;
  } catch {
    return null;
  }
}

export async function loadCmsPage(
  fetchImpl: typeof fetch,
  slug: string,
  lang: Lang
): Promise<{ page: SitePage; collections: Record<string, SiteEntry[]> } | null> {
  const client = cmsClient(fetchImpl);
  let page: SitePage;
  try {
    page = await client.getSitePage(SITE_KEY, slug, { lang });
  } catch {
    return null;
  }

  const blocks = (page.sections ?? []).filter((b) => b.type === 'collection' && b.collection);
  const keys = [...new Set(blocks.map(collectionKey))];
  const lists = await Promise.all(
    keys.map((key) => {
      const block = blocks.find((b) => collectionKey(b) === key)!;
      return client
        .getSiteEntries(SITE_KEY, {
          collection: block.collection,
          featured: block.featuredOnly,
          limit: block.limit,
          lang
        })
        .catch(() => [] as SiteEntry[]);
    })
  );

  return {
    page,
    collections: Object.fromEntries(keys.map((key, i) => [key, lists[i]]))
  };
}
