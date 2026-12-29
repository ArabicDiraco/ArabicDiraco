import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appHeaders, articleBlocks } from '$lib/server/appFeed';
import { appChapter, bookBlocks } from '$lib/server/appPlaces';
import { freeChapterText } from '$lib/server/books/free';

/** The text of one chapter, by its place in the book. */
export const GET: RequestHandler = async ({ locals, params }) => {
  const book = await locals.arabicdiraco.getBookBySlugOrId(params.slug).catch(() => null);
  const chapters = book ? await locals.arabicdiraco.getBookChapters(book.id).catch(() => []) : [];
  const chapter = chapters.find((c) => String(c.chapterNumber) === params.chapter);
  if (!book || !chapter) return json({ error: 'Chapter not found.' }, { status: 404 });
  const html = (await freeChapterText(book.id, chapter.chapterNumber)) ?? chapter.contentHtml;
  const blocks = html ? bookBlocks(html) : articleBlocks({ bodyMarkdown: chapter.contentMarkdown, content: chapter.content });
  return json({ chapter: appChapter(chapter), blocks }, { headers: appHeaders });
};
