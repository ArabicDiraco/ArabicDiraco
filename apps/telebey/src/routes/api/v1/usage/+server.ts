import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { ownedBy } from '$lib/server/ownEmail';
import { listSims } from '$lib/server/telebeyStore';
import { dataLeft, usageHistory } from '$lib/server/usage';

export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  const days = Math.min(366, Math.max(1, Number(event.url.searchParams.get('days') || 30)));
  const sims = (await listSims(ownedBy(user))).filter((s) => !s.hidden);
  const history = sims.length > 0 ? await usageHistory(sims.map((s) => s.id), days) : [];

  return v1Ok(
    event,
    {
      days,
      lines: sims.map((s) => ({
        simId: s.id,
        iccid: s.iccid,
        usedMb: s.dataUsedMb,
        limitMb: s.planDataLimitMb,
        remainingMb: dataLeft(s),
        country: s.country,
        network: s.network,
        updatedAt: s.usageAt
      })),
      history
    },
    200,
    { 'cache-control': 'private, no-store' }
  );
};
