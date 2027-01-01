import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { ingestWebhookEvent } from '$lib/server/core/webhookEngine';

const ALLOWED_PROVIDERS = new Set(['firsty', 'miragetel', 'telnyx', 'zetexa', 'sudarva', 'stripe', 'mock']);

function secretForProvider(provider: string): string {
  const keyMap: Record<string, string> = {
    firsty: process.env.FIRSTY_WEBHOOK_SECRET || process.env.SUPPLIER_WEBHOOK_SECRET || '',
    miragetel: process.env.MIRAGETEL_WEBHOOK_SECRET || process.env.SUPPLIER_WEBHOOK_SECRET || '',
    telnyx: process.env.TELNYX_WEBHOOK_SECRET || process.env.SUPPLIER_WEBHOOK_SECRET || '',
    zetexa: process.env.ZETEXA_WEBHOOK_SECRET || process.env.SUPPLIER_WEBHOOK_SECRET || '',
    sudarva: process.env.SUDARVA_WEBHOOK_SECRET || process.env.SUPPLIER_WEBHOOK_SECRET || '',
    stripe: process.env.STRIPE_WEBHOOK_SECRET || '',
    mock: process.env.MOCK_WEBHOOK_SECRET || process.env.SUPPLIER_WEBHOOK_SECRET || ''
  };
  return (keyMap[provider] ?? '').trim();
}

/** Centralized signed webhook processor: signature + 5-min replay check + dedupe + persistence + async queue. */
export const POST: RequestHandler = async (event) => {
  const provider = (event.params.provider ?? '').trim().toLowerCase();
  if (!ALLOWED_PROVIDERS.has(provider)) {
    return v1Error(event, 404, 'UNKNOWN_WEBHOOK_SOURCE', `Unsupported webhook source "${provider}".`);
  }

  const rawBody = await event.request.text();
  const result = await ingestWebhookEvent({
    source: provider,
    rawBody,
    signatureHeader: event.request.headers.get('x-webhook-signature') ?? event.request.headers.get('x-hub-signature-256'),
    timestampHeader: event.request.headers.get('x-webhook-timestamp'),
    secret: secretForProvider(provider),
    correlationId: event.locals.requestId
  });

  if (!result.ok) {
    return v1Error(event, result.status, result.code, result.message);
  }

  return v1Ok(
    event,
    {
      accepted: true,
      duplicate: result.duplicate,
      webhookId: result.id,
      eventId: result.eventId,
      jobId: result.jobId
    },
    result.duplicate ? 200 : 202,
    { 'cache-control': 'no-store' }
  );
};
