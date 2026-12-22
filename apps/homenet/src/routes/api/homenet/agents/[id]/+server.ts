import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readAgent, readBody } from '$lib/server/adminInput';
import { deleteAgent, updateAgent } from '$lib/server/homenetStore';

export const PATCH: RequestHandler = async ({ params, request }) => {
  const body = await readBody(request);
  if (!body) return json({ error: 'Invalid JSON payload.' }, { status: 400 });
  const parsed = readAgent(body);
  if (parsed.problem !== undefined) return json({ error: parsed.problem }, { status: 400 });
  const agent = await updateAgent(params.id, parsed.value);
  if (!agent) return json({ error: 'Agent not found.' }, { status: 404 });
  return json({ agent });
};

export const DELETE: RequestHandler = async ({ params }) => {
  await deleteAgent(params.id);
  return json({ deleted: true });
};
