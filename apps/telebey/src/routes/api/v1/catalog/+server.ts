import type { RequestHandler } from './$types';
import { v1Ok } from '$lib/server/apiV1';
import { CATALOG_CATEGORIES, GLOBAL_MARKETS } from '$lib/server/catalog/categories';
import { searchCatalogProducts } from '$lib/server/catalog/store';

export const GET: RequestHandler = async (event) => {
  const url = event.url;
  const country = (url.searchParams.get('country') ?? '').trim().toUpperCase() || undefined;
  const items = await searchCatalogProducts({
    q: url.searchParams.get('q') ?? undefined,
    category: url.searchParams.get('category') ?? undefined,
    department: url.searchParams.get('department') ?? undefined,
    brand: url.searchParams.get('brand') ?? undefined,
    storage: url.searchParams.get('storage') ?? undefined,
    color: url.searchParams.get('color') ?? undefined,
    country,
    status: url.searchParams.get('includePending') === '1' ? undefined : 'published',
    limit: Math.min(100, Number(url.searchParams.get('limit') ?? 50) || 50)
  });

  return v1Ok(
    event,
    {
      count: items.length,
      categoriesCount: CATALOG_CATEGORIES.length,
      markets: GLOBAL_MARKETS.map((m) => ({ countryCode: m.countryCode, currency: m.currency })),
      items
    },
    200,
    { 'cache-control': 'public, max-age=60, stale-while-revalidate=300' }
  );
};
