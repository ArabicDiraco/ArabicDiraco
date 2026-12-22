import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appHeaders, appStory, articleBlocks } from '$lib/server/appFeed';

/** One of our own stories with its text. Outside stories are read at the publisher. */
export const GET: RequestHandler = async ({ locals, params }) => {
  const article = await locals.arabicdiraco.getArticleBySlugOrId(params.slug).catch(() => null);
  if (!article) return json({ error: 'Story not found.' }, { status: 404 });
  return json(
    { story: appStory(article), minutes: article.readingTimeMinutes ?? null, blocks: articleBlocks(article) },
    { headers: appHeaders }
  );
};
