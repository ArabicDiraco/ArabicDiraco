import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { ownedBy } from '$lib/server/ownEmail';
import { listSims } from '$lib/server/telebeyStore';

export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  const sims = (await listSims(ownedBy(user))).filter((s) => !s.hidden);
  return v1Ok(event, { count: sims.length, sims }, 200, { 'cache-control': 'private, no-store' });
};
