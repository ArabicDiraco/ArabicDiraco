import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { deleteAgent, updateAgent } from '$lib/server/homenetStore';

export const PATCH: RequestHandler = async ({ params, request }) => {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return json({ error: 'Invalid JSON payload.' }, { status: 400 });
  const agent = await updateAgent(params.id, body);
  if (!agent) return json({ error: 'Agent not found.' }, { status: 404 });
  return json({ agent });
};

export const DELETE: RequestHandler = async ({ params }) => {
  await deleteAgent(params.id);
  return json({ deleted: true });
};
