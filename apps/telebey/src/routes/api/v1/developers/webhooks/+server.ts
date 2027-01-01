import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { authenticateDevBearer } from '$lib/server/developers/devApps';
import {
  listDevWebhooksAndDeliveries,
  recordSignedWebhookDelivery,
  registerDevWebhook,
  rotateDevWebhookSecret,
  type DevWebhookEventType
} from '$lib/server/developers/devWebhooks';

/** GET /api/v1/developers/webhooks — List registered webhooks, supported events & delivery logs. */
export const GET: RequestHandler = async (event) => {
  const auth = await authenticateDevBearer(event, 'webhooks:manage');
  if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);
  const data = await listDevWebhooksAndDeliveries(auth.app.id);
  return v1Ok(event, { appId: auth.app.id, ...data }, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/developers/webhooks — Register HTTPS webhook, rotate signing secret, or send/replay signed test event. */
export const POST: RequestHandler = async (event) => {
  const auth = await authenticateDevBearer(event, 'webhooks:manage');
  if (!auth.ok) return v1Error(event, auth.status, auth.code, auth.message);

  const body = (await event.request.json().catch(() => ({}))) as {
    action?: 'register' | 'rotate_secret' | 'test_delivery' | 'replay';
    webhookId?: string;
    url?: string;
    events?: string[];
    eventType?: DevWebhookEventType;
  };

  try {
    if (body.action === 'rotate_secret') {
      if (!body.webhookId) return v1Error(event, 400, 'VALIDATION_ERROR', 'webhookId is required.');
      const rotated = await rotateDevWebhookSecret(body.webhookId, auth.app.id);
      return v1Ok(event, rotated, 200, { 'cache-control': 'private, no-store' });
    }

    if (body.action === 'test_delivery' || body.action === 'replay') {
      if (!body.webhookId) return v1Error(event, 400, 'VALIDATION_ERROR', 'webhookId is required.');
      const delivery = await recordSignedWebhookDelivery({
        webhookId: body.webhookId,
        appId: auth.app.id,
        eventType: body.eventType ?? 'esim.provisioned',
        payload: { appId: auth.app.id, environment: auth.environment },
        isReplay: body.action === 'replay'
      });
      return v1Ok(event, { delivery }, 200, { 'cache-control': 'private, no-store' });
    }

    if (!body.url || !Array.isArray(body.events)) {
      return v1Error(event, 400, 'VALIDATION_ERROR', 'url and events[] are required.');
    }
    const created = await registerDevWebhook({ appId: auth.app.id, url: body.url, events: body.events });
    return v1Ok(event, created, 201, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'DEV_WEBHOOK_ERROR', err instanceof Error ? err.message : 'Webhook operation failed.');
  }
};
