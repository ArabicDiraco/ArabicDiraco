import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createAgent, listAgents } from '$lib/server/homenetStore';

export const GET: RequestHandler = async () => {
  const items = await listAgents();
  return json({ items, total: items.length }, { headers: { 'cache-control': 'no-store' } });
};

export const POST: RequestHandler = async ({ request }) => {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return json({ error: 'Invalid JSON payload.' }, { status: 400 });
  const name = String(body.name ?? '').trim();
  const agency = String(body.agency ?? '').trim();
  if (!name || !agency) return json({ error: 'Name and agency are required.' }, { status: 400 });
  const agent = await createAgent({
    name,
    agency,
    role: typeof body.role === 'string' ? body.role : undefined,
    phone: typeof body.phone === 'string' ? body.phone : undefined,
    email: typeof body.email === 'string' ? body.email : undefined,
    city: typeof body.city === 'string' ? body.city : undefined,
    bio: typeof body.bio === 'string' ? body.bio : undefined,
    avatarUrl: typeof body.avatarUrl === 'string' ? body.avatarUrl : undefined,
    verified: body.verified !== false
  });
  return json({ agent }, { status: 201 });
};
