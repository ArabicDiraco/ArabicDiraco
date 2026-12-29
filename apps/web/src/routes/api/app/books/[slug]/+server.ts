import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appHeaders } from '$lib/server/appFeed';
import { appBook, appChapter } from '$lib/server/appPlaces';

/** A book with the names of its chapters. */
export const GET: RequestHandler = async ({ locals, params }) => {
  const book = await locals.arabicdiraco.getBookBySlugOrId(params.slug).catch(() => null);
  if (!book) return json({ error: 'Book not found.' }, { status: 404 });
  const chapters = await locals.arabicdiraco.getBookChapters(book.id).catch(() => []);
  return json({ book: appBook(book), chapters: chapters.map(appChapter) }, { headers: appHeaders });
};
