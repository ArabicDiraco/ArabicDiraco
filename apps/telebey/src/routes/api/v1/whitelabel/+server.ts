import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import {
  listWhiteLabelConfigs,
  resolveWhiteLabelByDomain,
  upsertWhiteLabelConfig,
  type WhiteLabelConfig
} from '$lib/server/b2b/whiteLabel';
import { canLocals } from '$lib/server/core/rbac';

/**
 * GET /api/v1/whitelabel?domain=esim.brand.com — Public-safe white-label storefront branding resolver.
 * Admin without `?domain=` receives all configured tenants.
 */
export const GET: RequestHandler = async (event) => {
  const domain = event.url.searchParams.get('domain');
  if (domain) {
    const tenant = await resolveWhiteLabelByDomain(domain);
    if (!tenant) return v1Error(event, 404, 'TENANT_NOT_FOUND', `No active white-label storefront for "${domain}".`);
    return v1Ok(event, { tenant }, 200, { 'cache-control': 'public, max-age=30, stale-while-revalidate=120' });
  }

  if (!canLocals(event.locals, 'system:config') && !canLocals(event.locals, 'customers:read_all')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Provide ?domain=<host> or sign in as Admin.');
  }
  const tenants = await listWhiteLabelConfigs();
  return v1Ok(event, { count: tenants.length, tenants }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/whitelabel — Admin-controlled white-label tenant configuration (SSRF-validated URLs). */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires system:config permission.');
  }
  const body = (await event.request.json().catch(() => ({}))) as Partial<WhiteLabelConfig>;
  if (!body.orgId || !body.customDomain || !body.brandName) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'orgId, customDomain, and brandName are required.');
  }

  try {
    const config = await upsertWhiteLabelConfig({
      ...body,
      orgId: body.orgId,
      customDomain: body.customDomain,
      brandName: body.brandName
    });
    return v1Ok(event, { config }, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'WHITELABEL_CONFIG_ERROR', err instanceof Error ? err.message : 'Invalid white-label config.');
  }
};
