import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { listB2bOrgs } from '$lib/server/b2b/resellerHierarchy';
import { resolveEnterpriseCaller } from '$lib/server/enterprise/routeAuth';
import { getEnterpriseTenant } from '$lib/server/enterprise/tenantCore';
import { registerTenantReseller } from '$lib/server/enterprise/whiteLabelCatalogAndBilling';

/** GET /api/v1/enterprise/resellers — List child resellers belonging exclusively to this enterprise tenant. */
export const GET: RequestHandler = async (event) => {
  const { caller, error } = await resolveEnterpriseCaller(event, event.url.searchParams.get('tenantId'));
  if (error || !caller) return error!;
  const tenant = await getEnterpriseTenant(caller.tenantId);
  if (!tenant) return v1Error(event, 404, 'NOT_FOUND', 'Tenant not found.');
  const resellers = await listB2bOrgs(tenant.orgId);
  return v1Ok(event, { tenantId: caller.tenantId, maxResellerDepth: tenant.maxResellerDepth, count: resellers.length, resellers }, 200, {
    'cache-control': 'private, no-store'
  });
};

/** POST /api/v1/enterprise/resellers — Onboard a child reseller under this enterprise tenant. */
export const POST: RequestHandler = async (event) => {
  const body = (await event.request.json().catch(() => ({}))) as {
    tenantId?: string;
    companyName?: string;
    contactEmail?: string;
    countryCode?: string;
    commissionPct?: number;
  };
  const { caller, error } = await resolveEnterpriseCaller(event, body.tenantId);
  if (error || !caller) return error!;

  if (!body.companyName?.trim() || !body.contactEmail?.trim()) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'companyName and contactEmail are required.');
  }

  try {
    const reseller = await registerTenantReseller({
      tenantId: caller.tenantId,
      companyName: body.companyName,
      contactEmail: body.contactEmail,
      countryCode: body.countryCode,
      commissionPct: body.commissionPct,
      actor: caller.actor
    });
    return v1Ok(event, { reseller }, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'RESELLER_ERROR', err instanceof Error ? err.message : 'Reseller onboarding failed.');
  }
};
