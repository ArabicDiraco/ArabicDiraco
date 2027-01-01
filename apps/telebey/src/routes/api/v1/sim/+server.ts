import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { ownedBy } from '$lib/server/ownEmail';
import { blockOwnSim, changeOwnLine, requestActivation } from '$lib/server/simFlow';
import { listSims } from '$lib/server/telebeyStore';

export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  const sims = (await listSims(ownedBy(user))).filter((s) => !s.hidden);
  return v1Ok(event, { count: sims.length, sims }, 200, { 'cache-control': 'private, no-store' });
};

export const POST: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  try {
    const body = (await event.request.json()) as { action?: string; simId?: string; iccid?: string; nickname?: string };
    if (body.action === 'activate') {
      const sim = await requestActivation({ simId: body.simId, iccid: body.iccid }, user);
      return v1Ok(event, { sim }, 200, { 'cache-control': 'private, no-store' });
    }
    if (body.action === 'block' && body.simId) {
      const sim = await blockOwnSim(body.simId, user);
      return v1Ok(event, { sim }, 200, { 'cache-control': 'private, no-store' });
    }
    if (body.action === 'rename' && body.simId) {
      await changeOwnLine(body.simId, { nickname: body.nickname ?? '' }, user);
      return v1Ok(event, { updated: true, simId: body.simId }, 200, { 'cache-control': 'private, no-store' });
    }
    return v1Error(event, 400, 'VALIDATION_ERROR', 'action must be activate, block, or rename.');
  } catch (err) {
    return v1Error(event, 400, 'SIM_ACTION_ERROR', err instanceof Error ? err.message : 'SIM action failed.');
  }
};
