import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { getCustomerSuperAppSnapshot } from '$lib/server/customer/superAppHub';

/** GET /api/v1/customer/superapp — Unified 12-section Customer Super App payload for Web, iOS, and Android. */
export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');

  const marketCode = event.url.searchParams.get('market') || 'SA';
  const lang = event.url.searchParams.get('lang') || 'en';
  const rawPlatform = event.url.searchParams.get('platform') || 'web';
  const clientPlatform = rawPlatform === 'ios' || rawPlatform === 'android' ? rawPlatform : 'web';

  const data = await getCustomerSuperAppSnapshot(user, { marketCode, lang, clientPlatform });
  return v1Ok(event, data, 200, { 'cache-control': 'private, no-store' });
};
