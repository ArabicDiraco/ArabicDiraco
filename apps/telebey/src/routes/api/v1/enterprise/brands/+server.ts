import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { resolveEnterpriseCaller } from '$lib/server/enterprise/routeAuth';
import {
  getEnterpriseBrand,
  listBrandDomains,
  registerBrandDomain,
  resolvePublicBrandByDomain,
  upsertEnterpriseBrand,
  verifyBrandDomain,
  type DomainRole
} from '$lib/server/enterprise/tenantCore';

/**
 * GET /api/v1/enterprise/brands
 * - Public storefront lookup via `?domain=esim.brand-example.com` (never exposes internal tenant/org IDs or secrets).
 * - Tenant/Admin lookup returns full brand config & DNS verification records.
 */
export const GET: RequestHandler = async (event) => {
  const domain = event.url.searchParams.get('domain');
  if (domain && domain.trim()) {
    const resolved = await resolvePublicBrandByDomain(domain);
    if (!resolved) return v1Error(event, 404, 'BRAND_DOMAIN_NOT_FOUND', 'No active verified white-label brand found for this domain.');
    return v1Ok(event, { storefront: resolved }, 200, { 'cache-control': 'public, max-age=60' });
  }

  const { caller, error } = await resolveEnterpriseCaller(event, event.url.searchParams.get('tenantId'));
  if (error || !caller) return error!;

  const [brand, domains] = await Promise.all([getEnterpriseBrand(caller.tenantId), listBrandDomains(caller.tenantId)]);
  return v1Ok(event, { tenantId: caller.tenantId, brand, domains }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/enterprise/brands — Configure white-label brand, register custom domain/subdomain, or verify DNS TXT token. */
export const POST: RequestHandler = async (event) => {
  const body = (await event.request.json().catch(() => ({}))) as {
    action?: 'upsert_brand' | 'register_domain' | 'verify_domain';
    tenantId?: string;
    brandName?: string;
    logoUrl?: string;
    faviconUrl?: string;
    primaryColor?: string;
    secondaryColor?: string;
    typography?: string;
    languages?: string[];
    currencies?: string[];
    supportEmail?: string;
    termsUrl?: string;
    privacyUrl?: string;
    mobileAppName?: string;
    bundleIdIos?: string;
    packageNameAndroid?: string;
    deepLinkScheme?: string;
    hostname?: string;
    role?: DomainRole;
    domainId?: string;
    presentedTxtToken?: string;
  };

  const { caller, error } = await resolveEnterpriseCaller(event, body.tenantId);
  if (error || !caller) return error!;

  try {
    if (body.action === 'register_domain') {
      if (!body.hostname) return v1Error(event, 400, 'VALIDATION_ERROR', 'hostname is required.');
      const domain = await registerBrandDomain({
        tenantId: caller.tenantId,
        hostname: body.hostname,
        role: body.role,
        actor: caller.actor
      });
      return v1Ok(event, { domain }, 201, { 'cache-control': 'private, no-store' });
    }

    if (body.action === 'verify_domain') {
      if (!body.domainId || !body.presentedTxtToken) {
        return v1Error(event, 400, 'VALIDATION_ERROR', 'domainId and presentedTxtToken are required.');
      }
      const domain = await verifyBrandDomain({
        tenantId: caller.tenantId,
        domainId: body.domainId,
        presentedTxtToken: body.presentedTxtToken,
        actor: caller.actor
      });
      return v1Ok(event, { domain }, 200, { 'cache-control': 'private, no-store' });
    }

    if (!body.brandName?.trim()) return v1Error(event, 400, 'VALIDATION_ERROR', 'brandName is required.');
    const brand = await upsertEnterpriseBrand({
      tenantId: caller.tenantId,
      brandName: body.brandName,
      logoUrl: body.logoUrl,
      faviconUrl: body.faviconUrl,
      primaryColor: body.primaryColor,
      secondaryColor: body.secondaryColor,
      typography: body.typography,
      languages: body.languages,
      currencies: body.currencies,
      supportEmail: body.supportEmail,
      termsUrl: body.termsUrl,
      privacyUrl: body.privacyUrl,
      mobileAppName: body.mobileAppName,
      bundleIdIos: body.bundleIdIos,
      packageNameAndroid: body.packageNameAndroid,
      deepLinkScheme: body.deepLinkScheme,
      actor: caller.actor
    });
    return v1Ok(event, { brand }, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Brand operation failed.';
    const status = msg.includes('CROSS_TENANT_ACCESS_BLOCKED') ? 403 : 400;
    return v1Error(event, status, status === 403 ? 'CROSS_TENANT_ACCESS_BLOCKED' : 'BRAND_CONFIG_ERROR', msg);
  }
};
