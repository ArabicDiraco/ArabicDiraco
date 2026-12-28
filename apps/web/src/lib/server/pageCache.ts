import { expandTargets, loadGeoConfig, type GeoPolicyConfig } from '@arabicdiraco/geo-guard';
import { SESSION_COOKIE } from './appSession';
import { AUTHENTIC_SESSION_COOKIE } from './authenticSession';

/**
 * Netlify keeps a finished page for everybody, so that it doesn't have to be made again for each visitor. Only the pages
 * below, only for visitors who are not logged in, and never an error or a page that sets a cookie. A new version of the
 * website empties it. Browsers ask every time whether the page changed.
 */
interface Keep {
  /** Seconds a page is used as it is. */
  fresh: number;
  /** Seconds after that in which visitors still get it, while a new one is made for the next visitor. */
  stale: number;
}

const PRICES: Keep = { fresh: 60, stale: 240 };
const LISTS: Keep = { fresh: 120, stale: 600 };
const STORIES: Keep = { fresh: 600, stale: 3_600 };
const TEXTS: Keep = { fresh: 1_800, stale: 86_400 };

const PAGES: Record<string, Keep> = {
  '/': LISTS,
  '/overview': LISTS,
  '/discover': LISTS,
  '/news': LISTS,
  '/news/category/[category]': LISTS,
  '/news/[slug]': STORIES,
  '/article/[hash]/[id]': STORIES,
  '/markets': PRICES,
  '/markets/crypto': PRICES,
  '/markets/crypto/[id]': PRICES,
  '/markets/currencies': PRICES,
  '/markets/stocks': PRICES,
  '/markets/stocks/[symbol]': PRICES,
  '/radio': LISTS,
  '/radio/[slug]': LISTS,
  '/podcasts': LISTS,
  '/podcasts/[slug]': LISTS,
  '/podcasts/[slug]/episodes/[episodeSlug]': STORIES,
  '/audio': LISTS,
  '/audio/[slug]': STORIES,
  '/tv/[[channel]]': LISTS,
  '/books': LISTS,
  '/books/[slug]': STORIES,
  '/books/[slug]/read/[chapter]': TEXTS,
  '/creators': LISTS,
  '/meetings': LISTS,
  '/homenet': LISTS,
  '/homenet/[id]': LISTS,
  '/homenet/agents': TEXTS,
  '/homenet/submit': TEXTS,
  '/homenet/market': TEXTS,
  '/homenet/mortgage': TEXTS,
  '/homenet/news': LISTS,
  '/Banking': LISTS,
  '/Banking/card': TEXTS,
  '/app': TEXTS,
  '/stickers': TEXTS,
  '/privacy': TEXTS,
  '/[page=corporate]': LISTS,
  '/activities/[slug]': LISTS,
  '/corporate/[...rest]': LISTS,
  '/sitemap.xml': LISTS
};

/** Every country that can't open the website, so that a page kept for others never reaches it. */
export function closedCountries(config: GeoPolicyConfig): string[] {
  const open = new Set(expandTargets(config.blockedRegionExceptions));
  const closed = config.enabled ? [...expandTargets(config.blockedRegions).filter((c) => !open.has(c)), ...expandTargets(config.blockedCountries)] : [];
  return [...new Set(closed)].sort();
}

export interface PageAnswer {
  route: string | null;
  method: string;
  signedIn: boolean;
  /** The answer to a click inside the website: the data of a page, without the page around it. */
  dataOnly: boolean;
  response: Response;
}

/**
 * Says on the answer how Netlify may keep it. What makes two visitors get a different answer has to be the same on every
 * answer of a page, also on the ones that are not kept: Netlify goes by the first one it saw.
 */
export async function keepPage({ route, method, signedIn, dataOnly, response }: PageAnswer, config: GeoPolicyConfig = loadGeoConfig()): Promise<void> {
  const { headers } = response;
  const closed = closedCountries(config);
  const differs = ['query', `cookie=${SESSION_COOKIE}|${AUTHENTIC_SESSION_COOKIE}`];
  if (closed.length) differs.push(`country=${closed.join('+')}`);
  headers.set('Netlify-Vary', differs.join(','));

  // Even when the page itself says "public".
  if (signedIn || headers.has('set-cookie')) return headers.set('Netlify-CDN-Cache-Control', 'no-store');

  const keep = route && Object.hasOwn(PAGES, route) ? PAGES[route] : null;
  if (!keep || method !== 'GET' || response.status !== 200 || config.redirects.length) return;
  // SvelteKit forbids browsers to keep the data of a page; that is not about Netlify. What a page forbids stays forbidden.
  if (dataOnly ? !(await wholeData(response)) : /no-store|private/.test(headers.get('cache-control') ?? '')) return;

  headers.set('Netlify-CDN-Cache-Control', `public, durable, s-maxage=${keep.fresh}, stale-while-revalidate=${keep.stale}`);
  // These say where the first visitor was.
  headers.delete('X-Diraco-Country');
  headers.delete('X-Diraco-Geo-Policy');
}

/** The data of a page answers 200 also when a part of it is an error; that must not stay. */
async function wholeData(response: Response): Promise<boolean> {
  if (response.headers.get('content-type') !== 'application/json') return false;
  try {
    const data = (await response.clone().json()) as { type?: string; nodes?: ({ type?: string } | null)[] };
    return data.type === 'data' && !!data.nodes?.every((node) => node?.type !== 'error');
  } catch {
    return false;
  }
}
