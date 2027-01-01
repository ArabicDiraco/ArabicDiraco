import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { authenticatePartner, updatePartnerWebhook } from '$lib/server/global/partnerEngine';

/** GET /api/v1/partner/webhooks — Partner webhook endpoint config & API usage quota statistics. */
export const GET: RequestHandler = async (event) => {
  const auth = await authenticatePartner(event, 'webhooks:manage');
  if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);

  return v1Ok(
    event,
    {
      partnerId: auth.partner.id,
      webhookUrl: auth.partner.webhookUrl || null,
      usage: {
        requestsThisMonth: auth.partner.requestsThisMonth,
        monthlyQuota: auth.partner.monthlyQuota,
        remaining: Math.max(0, auth.partner.monthlyQuota - auth.partner.requestsThisMonth)
      }
    },
    200,
    { 'cache-control': 'private, no-store' }
  );
};

/** POST /api/v1/partner/webhooks — Configure partner webhook URL (HTTPS-only + SSRF-protected). */
export const POST: RequestHandler = async (event) => {
  const auth = await authenticatePartner(event, 'webhooks:manage');
  if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);

  const body = (await event.request.json().catch(() => ({}))) as { webhookUrl?: string };
  if (!body.webhookUrl) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'webhookUrl is required.');
  }

  try {
    const saved = await updatePartnerWebhook(auth.partner.id, body.webhookUrl);
    return v1Ok(event, { partnerId: auth.partner.id, webhookUrl: saved }, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'INVALID_WEBHOOK_URL', err instanceof Error ? err.message : 'Webhook URL rejected by SSRF policy.');
  }
};
