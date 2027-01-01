import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { listMarkets, upsertMarket, type MarketConfig } from '$lib/server/global/markets';

/** GET /api/v1/markets — Configurable multi-country market settings (SA initial launch + AE/NL/BE/EU/INTL). */
export const GET: RequestHandler = async (event) => {
  const includeDisabled = event.url.searchParams.get('all') === '1' && canLocals(event.locals, 'system:config');
  const markets = await listMarkets(!includeDisabled);
  return v1Ok(
    event,
    {
      initialLaunchMarket: 'SA',
      count: markets.length,
      markets
    },
    200,
    { 'cache-control': includeDisabled ? 'private, no-store' : 'public, max-age=30, stale-while-revalidate=120' }
  );
};

/** POST /api/v1/markets — Admin-only configurable market upsert (zero hardcoded country logic). */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires system:config permission.');
  }
  const body = (await event.request.json().catch(() => ({}))) as Partial<MarketConfig>;
  if (!body.countryCode) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'countryCode is required.');
  }
  const saved = await upsertMarket({ ...body, countryCode: body.countryCode });
  return v1Ok(event, { market: saved }, 200, { 'cache-control': 'private, no-store' });
};
