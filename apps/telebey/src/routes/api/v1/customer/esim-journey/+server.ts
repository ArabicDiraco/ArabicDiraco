import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { buildCustomerEsimExperience } from '$lib/server/customer/esimJourney';

/** GET /api/v1/customer/esim-journey — 10-step eSIM customer workflow + iOS 17.4+ Universal Link & Android EuiccManager instructions. */
export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');

  const simId = event.url.searchParams.get('simId') || undefined;
  const data = await buildCustomerEsimExperience(user, simId);
  return v1Ok(event, data, 200, { 'cache-control': 'private, no-store' });
};
