import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readBody, readNews } from '$lib/server/adminInput';
import { deleteNews, getNewsByIdOrSlug, updateNews } from '$lib/server/homenetStore';

export const GET: RequestHandler = async ({ params }) => {
  const article = await getNewsByIdOrSlug(params.id);
  if (!article) return json({ error: 'Article not found.' }, { status: 404 });
  return json({ article });
};

export const PATCH: RequestHandler = async ({ params, request }) => {
  const body = await readBody(request);
  if (!body) return json({ error: 'Invalid JSON payload.' }, { status: 400 });
  const parsed = readNews(body);
  if (parsed.problem !== undefined) return json({ error: parsed.problem }, { status: 400 });
  const article = await updateNews(params.id, parsed.value);
  if (!article) return json({ error: 'Article not found.' }, { status: 404 });
  return json({ article });
};

export const DELETE: RequestHandler = async ({ params }) => {
  await deleteNews(params.id);
  return json({ ok: true });
};
