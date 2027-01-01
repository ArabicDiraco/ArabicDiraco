import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { ownedBy } from '$lib/server/ownEmail';
import { listSims } from '$lib/server/telebeyStore';

/** /api/v1/numbers — Customer MSISDN / phone number assignments & voice/SMS service status. */
export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  const sims = (await listSims(ownedBy(user))).filter((s) => !s.hidden);
  const numbers = sims
    .filter((s) => Boolean(s.msisdn))
    .map((s) => ({
      msisdn: `+${s.msisdn}`,
      simId: s.id,
      iccid: s.iccid,
      status: s.status,
      services: { data: true, voice: false, sms: false }
    }));
  return v1Ok(event, { count: numbers.length, numbers }, 200, { 'cache-control': 'private, no-store' });
};
