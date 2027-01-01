import type { RequestHandler } from './$types';
import { v1Ok } from '$lib/server/apiV1';
import { siteUrl } from '$lib/server/authenticSession';
import { buildDeveloperPortalSpec, getPartnerPortalTelemetry } from '$lib/server/b2b/developerPortal';
import { authenticatePartner } from '$lib/server/global/partnerEngine';

/**
 * GET /api/v1/developer/portal — Partner Developer Portal.
 * Public callers receive OpenAPI links, TM Forum endpoints, sandbox guide, rate limits, error codes & SDK examples.
 * Authenticated partners also receive their own API request logs, webhook delivery logs, and quota stats.
 */
export const GET: RequestHandler = async (event) => {
  const spec = buildDeveloperPortalSpec(siteUrl());
  const auth = await authenticatePartner(event, 'catalog:read');

  if (!auth.ok) {
    return v1Ok(event, { ...spec, partnerTelemetry: null }, 200, {
      'cache-control': 'public, max-age=60, stale-while-revalidate=300'
    });
  }

  const telemetry = await getPartnerPortalTelemetry(auth.partner.id);
  return v1Ok(
    event,
    {
      ...spec,
      partnerTelemetry: {
        partnerId: auth.partner.id,
        tier: auth.partner.tier,
        requestsThisMonth: auth.partner.requestsThisMonth,
        monthlyQuota: auth.partner.monthlyQuota,
        ...telemetry
      }
    },
    200,
    { 'cache-control': 'private, no-store' }
  );
};
