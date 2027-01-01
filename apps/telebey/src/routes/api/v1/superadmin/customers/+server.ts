import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { searchSuperAdminCustomers } from '$lib/server/superadmin/businessOverview';
import { recordGovernanceAudit } from '$lib/server/superadmin/governance';

/** GET /api/v1/superadmin/customers — RBAC-protected Customer Management Center with mandatory audit logging. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'customers:read_all')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires customers:read_all permission.');
  }
  const q = event.url.searchParams.get('q') ?? '';
  const actor = event.locals.admin?.name || event.locals.admin?.id || 'admin';
  const result = await searchSuperAdminCustomers(q, 50);

  await recordGovernanceAudit({
    actorIdentity: actor,
    actorType: 'human_admin',
    action: 'customer.directory.search',
    affectedResource: 'superadmin:customers',
    newValue: `query="${q.slice(0, 60)}" matches=${result.total}`,
    result: 'success'
  });

  return v1Ok(event, result, 200, { 'cache-control': 'private, no-store' });
};
