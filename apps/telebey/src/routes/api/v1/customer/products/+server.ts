import type { RequestHandler } from './$types';
import { v1Ok } from '$lib/server/apiV1';
import { discoverGlobalProducts, type ProductCategory } from '$lib/server/customer/superAppHub';

/** GET /api/v1/customer/products — Provider-backed Global Data & Roaming Product Discovery + Side-by-Side Comparison. */
export const GET: RequestHandler = async (event) => {
  const marketCode = event.url.searchParams.get('market') || 'SA';
  const category = (event.url.searchParams.get('category') || 'all') as ProductCategory | 'all';
  const lang = event.url.searchParams.get('lang') || 'en';
  const compareParam = event.url.searchParams.get('compare') || '';
  const compareIds = compareParam
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6);

  const data = await discoverGlobalProducts({ marketCode, category, compareIds, lang });
  return v1Ok(event, data, 200, { 'cache-control': 'public, max-age=30' });
};
