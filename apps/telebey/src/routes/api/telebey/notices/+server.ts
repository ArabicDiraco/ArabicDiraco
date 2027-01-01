import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listCustomers } from '$lib/server/insights';
import { listNotices, readNotices, sendMessage } from '$lib/server/notices';
import { logAudit } from '$lib/server/telebeyStore';

export const GET: RequestHandler = async ({ locals }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  return json({ items: await listNotices(locals.user) });
};

/** Marks all of the member's notifications as read. */
export const PATCH: RequestHandler = async ({ locals }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  await readNotices(locals.user);
  return json({ ok: true });
};

/** Admin only: a message to one customer (`to` is an email address) or to `all`. */
export const POST: RequestHandler = async ({ request }) => {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const title = String(body.title ?? '').trim().slice(0, 100);
  const text = String(body.text ?? '').trim().slice(0, 1000);
  const to = String(body.to ?? '').trim().toLowerCase();
  if (!title || !text) return json({ error: 'Write a title and a message.' }, { status: 400 });
  const customers = await listCustomers();
  const chosen = to === 'all' ? customers : customers.filter((c) => c.email === to);
  if (!chosen.length) return json({ error: to === 'all' ? 'There are no customers yet.' : 'No customer has that email address.' }, { status: 404 });
  await sendMessage(chosen.map((c) => ({ userId: null, userEmail: c.email })), title, text);
  await logAudit('admin', 'SEND_NOTICE', to, `${title} (${chosen.length})`);
  return json({ sent: chosen.length }, { status: 201 });
};
