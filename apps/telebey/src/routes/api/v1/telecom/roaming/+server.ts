import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { listRoamingZones, setSubscriptionRoamingControl } from '$lib/server/telecom/roamingEngine';

/** GET /api/v1/telecom/roaming — International roaming availability, partner networks & tariffs. */
export const GET: RequestHandler = async (event) => {
  const zones = await listRoamingZones();
  return v1Ok(
    event,
    {
      count: zones.length,
      directBilateralAgreementClaimed: false,
      zones
    },
    200,
    { 'cache-control': 'public, max-age=30, stale-while-revalidate=120' }
  );
};

/** POST /api/v1/telecom/roaming — Set per-subscription roaming restrictions, blocked countries, and daily data cap. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'telecom:provision') && !canLocals(event.locals, 'customers:manage')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires telecom:provision or customers:manage permission.');
  }

  const body = (await event.request.json().catch(() => ({}))) as {
    subscriptionId?: string;
    roamingEnabled?: boolean;
    blockedCountries?: string[];
    dailyCapMb?: number;
  };
  if (!body.subscriptionId || typeof body.roamingEnabled !== 'boolean') {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'subscriptionId and roamingEnabled are required.');
  }

  const saved = await setSubscriptionRoamingControl({
    subscriptionId: body.subscriptionId,
    roamingEnabled: body.roamingEnabled,
    blockedCountries: body.blockedCountries,
    dailyCapMb: body.dailyCapMb
  });
  return v1Ok(event, { control: saved }, 200, { 'cache-control': 'private, no-store' });
};
