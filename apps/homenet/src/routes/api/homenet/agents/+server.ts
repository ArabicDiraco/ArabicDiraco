import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readAgent, readBody } from '$lib/server/adminInput';
import { createAgent, listAgents } from '$lib/server/homenetStore';
import { AGENT_TEXTS, arabicTexts } from '$lib/server/localize';

export const GET: RequestHandler = async ({ url, locals }) => {
  const items = await listAgents({ includeUnverified: url.searchParams.get('all') === '1' });
  return json(
    { items: locals.admin ? items.map((a) => ({ ...a, ar: arabicTexts(a, AGENT_TEXTS) })) : items, total: items.length },
    { headers: { 'cache-control': 'no-store' } });
};

export const POST: RequestHandler = async ({ request }) => {
  const body = await readBody(request);
  if (!body) return json({ error: 'Invalid JSON payload.' }, { status: 400 });
  const parsed = readAgent(body);
  if (parsed.problem !== undefined) return json({ error: parsed.problem }, { status: 400 });
  const { name, agency } = parsed.value;
  if (!name || !agency) return json({ error: 'Name and agency are required.' }, { status: 400 });
  return json({ agent: await createAgent({ ...parsed.value, name, agency }) }, { status: 201 });
};
