import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readBody, readNews } from '$lib/server/adminInput';
import { createNews, listNews } from '$lib/server/homenetStore';
import { arabicTexts, NEWS_TEXTS } from '$lib/server/localize';

export const GET: RequestHandler = async ({ url }) => {
  // `all` is only for Admin (see adminAccess) and adds the Arabic to edit.
  const news = await listNews();
  const items = url.searchParams.has('all') ? news.map((n) => ({ ...n, ar: arabicTexts(n, NEWS_TEXTS) })) : news;
  return json({ items, total: items.length }, { headers: { 'cache-control': 'no-store' } });
};

export const POST: RequestHandler = async ({ request }) => {
  const body = await readBody(request);
  if (!body) return json({ error: 'Invalid JSON payload.' }, { status: 400 });
  const parsed = readNews(body);
  if (parsed.problem !== undefined) return json({ error: parsed.problem }, { status: 400 });
  const { title } = parsed.value;
  if (!title) return json({ error: 'Title is required.' }, { status: 400 });
  return json({ article: await createNews({ ...parsed.value, title }) }, { status: 201 });
};
