import type { RequestEvent } from '@sveltejs/kit';
import { v1Error } from '../apiV1';
import { canLocals } from '../core/rbac';
import { assertTenantIsolation, authenticateTenantApiKey } from './tenantCore';

export interface ResolvedEnterpriseCaller {
  kind: 'superadmin' | 'tenant_key';
  tenantId: string;
  actor: string;
}

/**
 * Resolves either a Super Admin or a scoped Tenant API key (`Bearer tbe_...` / `x-tenant-api-key`),
 * strictly rejecting cross-tenant access attempts (`403 CROSS_TENANT_ACCESS_BLOCKED`).
 */
export async function resolveEnterpriseCaller(
  event: RequestEvent,
  requestedTenantId?: string | null
): Promise<{ caller?: ResolvedEnterpriseCaller; error?: Response }> {
  const auth = event.request.headers.get('authorization') ?? '';
  const bearer = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
  const headerKey = event.request.headers.get('x-tenant-api-key')?.trim() ?? '';
  const rawKey = bearer.startsWith('tbe_') ? bearer : headerKey.startsWith('tbe_') ? headerKey : '';

  if (rawKey) {
    const keyCtx = await authenticateTenantApiKey(rawKey);
    if (!keyCtx) {
      return { error: v1Error(event, 401, 'INVALID_TENANT_KEY', 'Tenant API key is invalid, revoked, or tenant is suspended.') };
    }
    try {
      assertTenantIsolation(keyCtx.tenantId, requestedTenantId);
    } catch (err) {
      return { error: v1Error(event, 403, 'CROSS_TENANT_ACCESS_BLOCKED', err instanceof Error ? err.message : 'Cross-tenant access denied.') };
    }
    return {
      caller: {
        kind: 'tenant_key',
        tenantId: keyCtx.tenantId,
        actor: `tenant-key:${keyCtx.keyId}`
      }
    };
  }

  if (canLocals(event.locals, 'system:config') || canLocals(event.locals, 'customers:manage')) {
    const tid = (requestedTenantId ?? event.url.searchParams.get('tenantId') ?? '').trim();
    if (!tid) {
      return { error: v1Error(event, 400, 'TENANT_ID_REQUIRED', 'tenantId is required for Super Admin scoped operations.') };
    }
    return {
      caller: {
        kind: 'superadmin',
        tenantId: tid,
        actor: event.locals.admin?.name || event.locals.admin?.id || 'superadmin'
      }
    };
  }

  return { error: v1Error(event, 403, 'FORBIDDEN', 'Requires valid Tenant API key or Telebey Super Admin authorization.') };
}
