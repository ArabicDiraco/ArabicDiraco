import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import {
  createPartnerAccount,
  listPartners,
  type PartnerScope,
  type PartnerTier
} from '$lib/server/global/partnerEngine';

/** GET /api/v1/admin/partners — Admin-only listing of onboarded reseller/B2B partners & usage stats. */
export const GET: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:config') && !canLocals(event.locals, 'customers:read_all')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Administrator permission required.');
  }
  const partners = await listPartners();
  return v1Ok(event, { count: partners.length, partners }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/admin/partners — Admin-only onboarding & one-time scoped API key issuance (`tbp_...`). */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:config')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires system:config permission.');
  }
  const body = (await event.request.json().catch(() => ({}))) as {
    name?: string;
    contactEmail?: string;
    tier?: PartnerTier;
    scopes?: PartnerScope[];
    monthlyQuota?: number;
    whiteLabelBrand?: string;
    sandbox?: boolean;
  };
  if (!body.name || !body.contactEmail) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'name and contactEmail are required.');
  }

  const created = await createPartnerAccount({
    name: body.name,
    contactEmail: body.contactEmail,
    tier: body.tier,
    scopes: body.scopes,
    monthlyQuota: body.monthlyQuota,
    whiteLabelBrand: body.whiteLabelBrand,
    sandbox: body.sandbox
  });

  return v1Ok(
    event,
    {
      partner: created.partner,
      apiKey: created.apiKey,
      warning: 'Store this API key securely now — only its SHA-256 hash is persisted.'
    },
    201,
    { 'cache-control': 'private, no-store' }
  );
};
