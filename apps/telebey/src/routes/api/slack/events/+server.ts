import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleSlackEventCallback, type SlackEventEnvelope } from '$lib/server/slack/liveChat';
import { fromSlack } from '$lib/server/slack/verify';

/** Slack Events API endpoint (URL verification + signed event delivery for two-way live chat thread replies). */
export const POST: RequestHandler = async (event) => {
  const raw = await fromSlack(event);
  if (raw instanceof Response) return raw;
  let body: (SlackEventEnvelope & { challenge?: string }) | null = null;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  if (body?.type === 'url_verification' && body.challenge) {
    return json({ challenge: body.challenge });
  }
  if (body?.type === 'event_callback') {
    const result = await handleSlackEventCallback(body).catch((err) => {
      console.error('[slack:events]', err instanceof Error ? err.message : 'Event handling error');
      return { handled: false };
    });
    return json({ ok: true, ...result });
  }
  return json({ ok: true });
};
