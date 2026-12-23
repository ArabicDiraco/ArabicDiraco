import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createLead, getPropertyByIdOrSlug, listLeads } from '$lib/server/homenetStore';

export const GET: RequestHandler = async () => {
  const items = await listLeads();
  return json({ items, total: items.length }, { headers: { 'cache-control': 'no-store' } });
};

export const POST: RequestHandler = async ({ request }) => {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return json({ error: 'Invalid JSON payload.' }, { status: 400 });
  const name = String(body.name ?? '').trim();
  const email = String(body.email ?? '').trim();
  if (!name || !email || !email.includes('@')) {
    return json({ error: 'Please provide your name and a valid email address.' }, { status: 400 });
  }
  const prop = typeof body.propertyId === 'string' && body.propertyId ? await getPropertyByIdOrSlug(body.propertyId) : null;
  const lead = await createLead({
    propertyId: prop?.id ?? (typeof body.propertyId === 'string' ? body.propertyId : null),
    propertyTitle: prop?.title ?? (typeof body.propertyTitle === 'string' ? body.propertyTitle : ''),
    agentId: prop?.agentId ?? (typeof body.agentId === 'string' ? body.agentId : null),
    name,
    email,
    phone: typeof body.phone === 'string' ? body.phone : '',
    message: typeof body.message === 'string' ? body.message : '',
    preferredDate: typeof body.preferredDate === 'string' ? body.preferredDate : null
  });
  if (!lead) return json({ error: 'Your request could not be saved. Please try again in a few minutes.' }, { status: 503 });
  return json({ lead }, { status: 201 });
};
