import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import {
  listMnoOperators,
  mvnoCoreGovernanceStatus,
  upsertMnoOperator,
  type MnoOperatorConfig,
  type NetworkTech
} from '$lib/server/telecom/mvnoEngine';

/** GET /api/v1/telecom/mvno — Multi-MNO operator registry, 2G/3G/4G/5G capabilities & MVNO core governance. */
export const GET: RequestHandler = async (event) => {
  const countryCode = event.url.searchParams.get('country');
  const tech = event.url.searchParams.get('tech') as NetworkTech | null;
  const operators = await listMnoOperators({ countryCode, tech });

  return v1Ok(
    event,
    {
      count: operators.length,
      governance: mvnoCoreGovernanceStatus(),
      operators
    },
    200,
    { 'cache-control': 'public, max-age=30, stale-while-revalidate=120' }
  );
};

/** POST /api/v1/telecom/mvno — Admin configuration of country-specific MNO operator entries. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'providers:manage') && !canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires providers:manage or system:config permission.');
  }

  const body = (await event.request.json().catch(() => ({}))) as Partial<MnoOperatorConfig>;
  if (!body.id || !body.countryCode || !body.operatorName || !body.mccMnc || !body.wholesaleProvider) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'id, countryCode, operatorName, mccMnc, and wholesaleProvider are required.');
  }

  const saved = await upsertMnoOperator({
    ...body,
    id: body.id,
    countryCode: body.countryCode,
    operatorName: body.operatorName,
    mccMnc: body.mccMnc,
    wholesaleProvider: body.wholesaleProvider
  });

  return v1Ok(event, { operator: saved }, 200, { 'cache-control': 'private, no-store' });
};
