import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import {
  createEnterpriseTenant,
  issueTenantApiKey,
  listEnterpriseTenants,
  updateEnterpriseTenantGovernance,
  type DataResidencyRegion,
  type EnterpriseTenant,
  type TenantStatus
} from '$lib/server/enterprise/tenantCore';

/** GET /api/v1/enterprise/tenants — Central Telebey Super Admin list of all enterprise tenants. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:config') && !canLocals(event.locals, 'customers:read_all')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Central Telebey Super Admin authorization required.');
  }
  const tenants = await listEnterpriseTenants();
  return v1Ok(event, { count: tenants.length, tenants }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/enterprise/tenants — Super Admin create tenant, approve/suspend/update fees, or issue scoped tenant API key. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires system:config Super Admin permission.');
  }
  const actor = event.locals.admin?.name || event.locals.admin?.id || 'superadmin';
  const body = (await event.request.json().catch(() => ({}))) as {
    action?: 'create' | 'governance' | 'issue_key';
    tenantId?: string;
    companyName?: string;
    contactEmail?: string;
    countryCode?: string;
    currency?: EnterpriseTenant['currency'];
    dataResidencyRegion?: DataResidencyRegion;
    assignedProviders?: string[];
    platformSubscriptionFeeMinor?: number;
    transactionFeeBps?: number;
    maxResellerDepth?: number;
    maxCustomers?: number;
    maxApiRpm?: number;
    status?: TenantStatus;
    keyName?: string;
    environment?: 'sandbox' | 'production';
    scopes?: string[];
  };

  try {
    if (body.action === 'governance') {
      if (!body.tenantId) return v1Error(event, 400, 'VALIDATION_ERROR', 'tenantId is required.');
      const tenant = await updateEnterpriseTenantGovernance({
        tenantId: body.tenantId,
        status: body.status,
        assignedProviders: body.assignedProviders,
        platformSubscriptionFeeMinor: body.platformSubscriptionFeeMinor,
        transactionFeeBps: body.transactionFeeBps,
        maxCustomers: body.maxCustomers,
        maxApiRpm: body.maxApiRpm,
        actor
      });
      return v1Ok(event, { tenant }, 200, { 'cache-control': 'private, no-store' });
    }

    if (body.action === 'issue_key') {
      if (!body.tenantId || !body.keyName) return v1Error(event, 400, 'VALIDATION_ERROR', 'tenantId and keyName are required.');
      const issued = await issueTenantApiKey({
        tenantId: body.tenantId,
        name: body.keyName,
        environment: body.environment,
        scopes: body.scopes,
        actor
      });
      return v1Ok(event, issued, 201, { 'cache-control': 'private, no-store' });
    }

    if (!body.companyName?.trim() || !body.contactEmail?.trim()) {
      return v1Error(event, 400, 'VALIDATION_ERROR', 'companyName and contactEmail are required.');
    }
    const tenant = await createEnterpriseTenant({
      companyName: body.companyName,
      contactEmail: body.contactEmail,
      countryCode: body.countryCode,
      currency: body.currency,
      dataResidencyRegion: body.dataResidencyRegion,
      assignedProviders: body.assignedProviders,
      platformSubscriptionFeeMinor: body.platformSubscriptionFeeMinor,
      transactionFeeBps: body.transactionFeeBps,
      maxResellerDepth: body.maxResellerDepth,
      actor
    });
    return v1Ok(event, { tenant }, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Tenant operation failed.';
    const code = msg.includes('TENANT_NOT_APPROVED') ? 403 : msg.includes('TENANT_SUSPENDED') ? 403 : 400;
    return v1Error(event, code, 'ENTERPRISE_TENANT_ERROR', msg);
  }
};
