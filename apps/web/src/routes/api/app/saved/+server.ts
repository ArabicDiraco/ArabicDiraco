import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appStory } from '$lib/server/appFeed';
import { privateHeaders, requireAppUser } from '$lib/server/appLogin';
import { authorName } from '$lib/news/articleView';
import { getStoredArticle, getStoredArticlesById, recordToArticle } from '$lib/server/news/articleStore';
import { listSavedItems, setSaved } from '$lib/server/socialStore';

/** Stories the person saved, on the website or in the app. */
export const GET: RequestHandler = async ({ request }) => {
  const user = await requireAppUser(request);
  const { items } = await listSavedItems(user.id, 'Article', 1, 500);
  const known = await getStoredArticlesById(items.map((i) => i.contentId));
  const stories = items.flatMap((i) => known.get(i.contentId) ?? []).map((r) => appStory(recordToArticle(r)));
  return json({ stories }, { headers: privateHeaders });
};

/** Body: { path, saved }, where path is a story's `path`. */
export const POST: RequestHandler = async ({ request }) => {
  const user = await requireAppUser(request);
  const body = await request.json().catch(() => null);
  const [, hash, id] = String(body?.path ?? '').match(/^\/article\/([a-f0-9]{6,16})\/(\d{6,12})$/) ?? [];
  if (!hash || typeof body?.saved !== 'boolean') throw error(400, 'Send a story and whether it is saved.');
  const record = await getStoredArticle(hash, id);
  if (!record) throw error(404, 'Story not found.');
  const article = recordToArticle(record);
  await setSaved('Article', article.id, user.id, body.saved, { title: article.title, slug: article.slug, author: authorName(article) });
  return json({ saved: body.saved }, { headers: privateHeaders });
};
