import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleSlackInteraction, type InteractivePayload } from '$lib/server/slack/actions';
import { fromSlack } from '$lib/server/slack/verify';

/**
 * Slack interactive button endpoint (Approve / Reject / Escalate), verified with SLACK_SIGNING_SECRET. Slack only looks whether this
 * arrived: what came of it goes to the message through the payload's response_url.
 */
export const POST: RequestHandler = async (event) => {
  const body = await fromSlack(event);
  if (body instanceof Response) return body;
  const raw = new URLSearchParams(body).get('payload');
  if (!raw) return json({ error: 'Missing interactive payload.' }, { status: 400 });
  let payload: InteractivePayload | null;
  try {
    payload = JSON.parse(raw);
  } catch {
    return json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }
  const { text } = await handleSlackInteraction(payload ?? {});
  return json({ response_type: 'ephemeral', replace_original: false, text });
};
