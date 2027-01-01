import { createHmac, timingSafeEqual } from 'node:crypto';
import { json, type RequestEvent } from '@sveltejs/kit';
import { wrongSeal } from '../watch';

const WINDOW = 300;
/** Signatures that were used, until they are too old anyway. Only Slack can fill this, because a signature has to be right first. */
const used = new Map<string, number>();

/**
 * Verifies Slack HTTP requests (slash commands, interactive payloads, events) using SLACK_SIGNING_SECRET with HMAC-SHA256.
 * A request counts for five minutes, and once: somebody who got hold of one can't send it again.
 */
export function verifySlackSignature(
  rawBody: string,
  timestampHeader: string | null,
  signatureHeader: string | null,
  secret = (process.env.SLACK_SIGNING_SECRET ?? '').trim(),
  nowMs = Date.now()
): { ok: boolean; reason?: string } {
  if (!secret) return { ok: false, reason: 'SLACK_SIGNING_SECRET is not configured.' };
  const time = (timestampHeader ?? '').trim();
  const given = (signatureHeader ?? '').trim();
  if (!time || !given) return { ok: false, reason: 'Missing X-Slack-Request-Timestamp or X-Slack-Signature.' };
  if (!/^\d{1,12}$/.test(time)) return { ok: false, reason: 'Invalid Slack timestamp.' };
  const now = nowMs / 1000;
  if (Math.abs(now - Number(time)) > WINDOW) return { ok: false, reason: 'Stale Slack request timestamp (> 5 minutes).' };

  const a = Buffer.from(`v0=${createHmac('sha256', secret).update(`v0:${time}:${rawBody}`).digest('hex')}`);
  const b = Buffer.from(given);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, reason: 'Invalid Slack signature.' };

  for (const [signature, until] of used) if (until < now) used.delete(signature);
  if (used.has(given)) return { ok: false, reason: 'This Slack request was used before.' };
  used.set(given, Number(time) + WINDOW);
  return { ok: true };
}

/** The body of a request that is really from Slack, or the answer to one that isn't. */
export async function fromSlack(event: RequestEvent): Promise<string | Response> {
  const { headers } = event.request;
  const body = await event.request.text();
  const check = verifySlackSignature(body, headers.get('x-slack-request-timestamp'), headers.get('x-slack-signature'));
  if (check.ok) return body;
  wrongSeal(event, 'Slack');
  return json({ error: check.reason }, { status: 401 });
}
