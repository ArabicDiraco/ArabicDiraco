import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { activeTelecomProvider, providersOverview } from '$lib/server/providers/engine';

export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'providers:read')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires providers:read permission.');
  }
  const check = event.url.searchParams.get('health') === '1';
  const active = activeTelecomProvider();
  const health = check && active ? await active.healthCheck() : null;
  return v1Ok(event, { ...providersOverview(), health }, 200, { 'cache-control': 'private, no-store' });
};
