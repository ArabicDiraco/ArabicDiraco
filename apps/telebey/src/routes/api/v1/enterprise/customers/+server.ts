import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { resolveEnterpriseCaller } from '$lib/server/enterprise/routeAuth';
import {
  listTenantCustomers,
  listTenantSales,
  recordTenantSale,
  registerTenantCustomer
} from '$lib/server/enterprise/whiteLabelCatalogAndBilling';

/** GET /api/v1/enterprise/customers — List tenant-isolated customers & double-entry sales records. */
export const GET: RequestHandler = async (event) => {
  const { caller, error } = await resolveEnterpriseCaller(event, event.url.searchParams.get('tenantId'));
  if (error || !caller) return error!;
  const [customers, sales] = await Promise.all([listTenantCustomers(caller.tenantId), listTenantSales(caller.tenantId)]);
  return v1Ok(event, { tenantId: caller.tenantId, customers, sales }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/enterprise/customers — Register tenant customer OR record auditable double-entry sale & reseller commission. */
export const POST: RequestHandler = async (event) => {
  const body = (await event.request.json().catch(() => ({}))) as {
    action?: 'register_customer' | 'record_sale';
    tenantId?: string;
    email?: string;
    fullName?: string;
    countryCode?: string;
    resellerOrgId?: string;
    tenantCustomerId?: string;
    tenantProductId?: string;
  };
  const { caller, error } = await resolveEnterpriseCaller(event, body.tenantId);
  if (error || !caller) return error!;

  try {
    if (body.action === 'record_sale') {
      if (!body.tenantCustomerId || !body.tenantProductId) {
        return v1Error(event, 400, 'VALIDATION_ERROR', 'tenantCustomerId and tenantProductId are required.');
      }
      const sale = await recordTenantSale({
        tenantId: caller.tenantId,
        tenantCustomerId: body.tenantCustomerId,
        tenantProductId: body.tenantProductId,
        resellerOrgId: body.resellerOrgId,
        actor: caller.actor
      });
      return v1Ok(event, { sale }, 201, { 'cache-control': 'private, no-store' });
    }

    if (!body.email?.trim() || !body.fullName?.trim()) {
      return v1Error(event, 400, 'VALIDATION_ERROR', 'email and fullName are required.');
    }
    const customer = await registerTenantCustomer({
      tenantId: caller.tenantId,
      email: body.email,
      fullName: body.fullName,
      countryCode: body.countryCode,
      resellerOrgId: body.resellerOrgId,
      actor: caller.actor
    });
    return v1Ok(event, { customer }, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Customer/sale operation failed.';
    const status = msg.includes('CROSS_TENANT_ACCESS_BLOCKED') ? 403 : 400;
    return v1Error(event, status, status === 403 ? 'CROSS_TENANT_ACCESS_BLOCKED' : 'ENTERPRISE_CUSTOMER_ERROR', msg);
  }
};
