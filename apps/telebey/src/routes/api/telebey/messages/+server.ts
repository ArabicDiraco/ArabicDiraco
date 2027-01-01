import { createHash } from 'node:crypto';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { TOO_MANY, tooMany } from '$lib/server/limit';
import { createMessage, listMessages, type SupportMessage } from '$lib/server/telebeySiteStore';
import { notifySupportTicket } from '$lib/server/slack/client';
import { sorry } from '$lib/server/sorry';

// Short-window server-side deduplication so double-submitting or retrying a contact form never sends duplicate Slack posts.
const DEDUP_WINDOW_MS = 120_000;
const recentSubmissions = new Map<string, { item: SupportMessage; slack: { delivered: boolean; queued: boolean }; until: number }>();

function pruneRecent(now: number) {
  for (const [k, v] of recentSubmissions) {
    if (v.until <= now) recentSubmissions.delete(k);
  }
}

export const GET: RequestHandler = async ({ locals }) => {
  if (locals.admin) return json({ items: await listMessages() });
  if (!locals.user) {
    return json({ error: 'Sign in to view your messages.' }, { status: 401 });
  }
  const items = await listMessages(locals.user.id);
  return json({ items });
};

export const POST: RequestHandler = async (event) => {
  const { request, locals } = event;
  if (tooMany(event, 'message', 10)) return json({ error: TOO_MANY }, { status: 429 });
  try {
    const body = await request.json();
    const kind = body.kind === 'homenet' ? 'homenet' : 'support';
    const name = String(body.name || locals.user?.displayName || '').trim();
    const email = String(body.email || locals.user?.email || '').trim();
    const subject = String(body.subject ?? '').trim();
    const message = String(body.message ?? '').trim();

    const idemKey = String(request.headers.get('idempotency-key') || body.idempotencyKey || '').trim().slice(0, 100);
    const dedupHash = createHash('sha256')
      .update(idemKey ? `idem:${idemKey}` : `content:${kind}:${email.toLowerCase()}:${subject}:${message}`)
      .digest('hex');

    const now = Date.now();
    pruneRecent(now);
    const existing = recentSubmissions.get(dedupHash);
    if (existing && existing.until > now) {
      return json({ item: existing.item, duplicate: true, slack: existing.slack }, { status: 200 });
    }

    const item = await createMessage({
      kind,
      user: locals.user,
      name,
      email,
      subject,
      message
    });

    const slackRes = await notifySupportTicket(item).catch((err) => {
      console.error('[slack]', err instanceof Error ? err.message : 'Slack notify error');
      return { ok: false, queued: false, skipped: false };
    });

    const slack = { delivered: slackRes.ok, queued: slackRes.queued };
    recentSubmissions.set(dedupHash, { item, slack, until: now + DEDUP_WINDOW_MS });

    return json({ item, duplicate: false, slack }, { status: 201 });
  } catch (err) {
    return sorry(err, 'Could not send message.');
  }
};
