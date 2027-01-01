import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import {
  isMarketplaceEnabled,
  issueSupplierApiKey,
  listMarketplaceSuppliers,
  registerMarketplaceSupplier,
  reviewMarketplaceSupplier,
  type SupplierCategory,
  type SupplierStatus
} from '$lib/server/marketplace/exchangeCore';

/** GET /api/v1/marketplace/suppliers — Super Admin lists all suppliers; buyers see verified supplier profiles only. */
export const GET: RequestHandler = async (event) => {
  if (!isMarketplaceEnabled()) return v1Error(event, 503, 'FEATURE_DISABLED', 'Marketplace feature flag is disabled.');
  const isAdmin = canLocals(event.locals, 'system:config') || canLocals(event.locals, 'providers:read');
  const suppliers = await listMarketplaceSuppliers(isAdmin ? undefined : 'verified');
  const safe = isAdmin
    ? suppliers
    : suppliers.map((s) => ({
        id: s.id,
        companyName: s.companyName,
        category: s.category,
        supportedCountries: s.supportedCountries,
        uptimePct: s.uptimePct,
        activationSuccessPct: s.activationSuccessPct,
        avgLatencyMs: s.avgLatencyMs,
        reliabilityScore: s.reliabilityScore
      }));
  return v1Ok(event, { count: safe.length, suppliers: safe }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/marketplace/suppliers — Register supplier (pending_verification), Super Admin review, or issue tbsup_ key. */
export const POST: RequestHandler = async (event) => {
  if (!isMarketplaceEnabled()) return v1Error(event, 503, 'FEATURE_DISABLED', 'Marketplace feature flag is disabled.');
  const isAdmin = canLocals(event.locals, 'system:config') || canLocals(event.locals, 'providers:manage');
  const body = (await event.request.json().catch(() => ({}))) as {
    action?: 'register' | 'review' | 'issue_key';
    supplierId?: string;
    status?: SupplierStatus;
    companyName?: string;
    category?: SupplierCategory;
    contactEmail?: string;
    licenseRef?: string;
    businessDocRef?: string;
    supportedCountries?: string[];
    apiBaseUrl?: string;
    webhookUrl?: string;
    docsUrl?: string;
    uptimePct?: number;
    activationSuccessPct?: number;
    avgLatencyMs?: number;
    keyName?: string;
  };

  try {
    if (body.action === 'review') {
      if (!isAdmin) return v1Error(event, 403, 'FORBIDDEN', 'Only authorized Telebey Super Admin can approve or suspend suppliers.');
      if (!body.supplierId || !body.status) return v1Error(event, 400, 'VALIDATION_ERROR', 'supplierId and status are required.');
      const supplier = await reviewMarketplaceSupplier({
        supplierId: body.supplierId,
        status: body.status,
        actor: event.locals.admin?.name || event.locals.admin?.id || 'superadmin'
      });
      return v1Ok(event, { supplier }, 200, { 'cache-control': 'private, no-store' });
    }

    if (body.action === 'issue_key') {
      if (!isAdmin) return v1Error(event, 403, 'FORBIDDEN', 'Only authorized Telebey Super Admin can issue Supplier API keys.');
      if (!body.supplierId || !body.keyName) return v1Error(event, 400, 'VALIDATION_ERROR', 'supplierId and keyName are required.');
      const key = await issueSupplierApiKey({
        supplierId: body.supplierId,
        name: body.keyName,
        actor: event.locals.admin?.name || event.locals.admin?.id || 'superadmin'
      });
      return v1Ok(event, key, 201, { 'cache-control': 'private, no-store' });
    }

    if (!body.companyName?.trim() || !body.category || !body.contactEmail?.trim() || !body.supportedCountries?.length) {
      return v1Error(event, 400, 'VALIDATION_ERROR', 'companyName, category, contactEmail, and supportedCountries are required.');
    }
    const supplier = await registerMarketplaceSupplier({
      companyName: body.companyName,
      category: body.category,
      contactEmail: body.contactEmail,
      licenseRef: body.licenseRef,
      businessDocRef: body.businessDocRef,
      supportedCountries: body.supportedCountries,
      apiBaseUrl: body.apiBaseUrl,
      webhookUrl: body.webhookUrl,
      docsUrl: body.docsUrl,
      uptimePct: body.uptimePct,
      activationSuccessPct: body.activationSuccessPct,
      avgLatencyMs: body.avgLatencyMs,
      actor: event.locals.admin?.name || body.contactEmail
    });
    return v1Ok(event, { supplier }, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Supplier operation failed.';
    const status = msg.includes('SUPPLIER_NOT_VERIFIED') ? 403 : 400;
    return v1Error(event, status, status === 403 ? 'SUPPLIER_NOT_VERIFIED' : 'SUPPLIER_ERROR', msg);
  }
};
