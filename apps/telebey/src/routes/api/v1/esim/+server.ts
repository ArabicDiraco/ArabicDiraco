import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { checkIdempotency, storeIdempotency, validateIdempotencyKey } from '$lib/server/idempotency';
import { ownedBy } from '$lib/server/ownEmail';
import { requestActivation } from '$lib/server/simFlow';
import { spnStatus } from '$lib/server/supplier';
import { listSims } from '$lib/server/telebeyStore';

export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  const esims = (await listSims(ownedBy(user)))
    .filter((s) => !s.hidden && s.simType === 'esim')
    .map((s) => ({
      id: s.id,
      iccid: s.iccid,
      msisdn: s.msisdn,
      status: s.status,
      planName: s.planName,
      nickname: s.nickname,
      activationCode: s.activationCode,
      apn: s.apn,
      dataUsedMb: s.dataUsedMb,
      dataLimitMb: s.planDataLimitMb,
      expiresAt: s.expiresAt
    }));
  return v1Ok(event, { count: esims.length, spn: spnStatus(), esims }, 200, { 'cache-control': 'private, no-store' });
};

export const POST: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');

  let idemKey: string | null = null;
  try {
    idemKey = validateIdempotencyKey(event.request.headers.get('idempotency-key'));
  } catch (err) {
    return v1Error(event, 400, 'INVALID_IDEMPOTENCY_KEY', err instanceof Error ? err.message : 'Invalid Idempotency-Key.');
  }

  try {
    const body = (await event.request.json()) as { simId?: string; iccid?: string };
    let hash = '';
    if (idemKey) {
      const hit = await checkIdempotency('v1:esim:activate', user.id, idemKey, body);
      if (hit.hit) {
        if (hit.conflict) return v1Error(event, 409, 'IDEMPOTENCY_CONFLICT', 'Idempotency-Key reused with different payload.');
        return v1Ok(event, hit.body, hit.statusCode, { 'cache-control': 'private, no-store', 'x-idempotent-replayed': 'true' });
      }
      hash = hit.hash;
    }

    const sim = await requestActivation({ simId: body.simId, iccid: body.iccid }, user);
    const data = { esim: sim };
    if (idemKey) await storeIdempotency('v1:esim:activate', user.id, idemKey, hash, 200, data);
    return v1Ok(event, data, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'ESIM_ACTIVATION_ERROR', err instanceof Error ? err.message : 'Could not activate eSIM.');
  }
};
