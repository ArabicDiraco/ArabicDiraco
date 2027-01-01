import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readBody } from '$lib/server/adminInput';
import { problem } from '$lib/server/appMember';
import { listLeads } from '$lib/server/homenetStore';
import { readRequest, sendRequest } from '$lib/server/requests';

export const GET: RequestHandler = async () => {
  const items = await listLeads();
  return json({ items, total: items.length }, { headers: { 'cache-control': 'no-store' } });
};

/** `{propertyId | agentId | propertyTitle, name, email, phone, preferredDate, message}` from the phone app. */
export const POST: RequestHandler = async (event) => {
  const body = await readBody(event.request);
  if (!body) return json({ error: 'Invalid JSON payload.' }, { status: 400 });
  const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  const sent = await sendRequest(event, readRequest(body), {
    propertyId: text(body.propertyId),
    agentId: text(body.agentId),
    title: text(body.propertyTitle)
  });
  if (sent.error !== undefined) return problem(event.locals, sent.error, sent.status);
  return json({ lead: { id: sent.id } }, { status: 201 });
};
