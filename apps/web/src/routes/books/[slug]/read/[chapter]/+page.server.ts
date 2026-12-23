import { error, isHttpError } from '@sveltejs/kit';
import { freeChapterText } from '$lib/server/books/free';
import type { PageServerLoad } from './$types';

/** The list beside the text needs the names only: the text of the other chapters would make the page very heavy. */
const nameOnly = <T extends object>(chapter: T) => ({ ...chapter, content: undefined, contentHtml: undefined, contentMarkdown: undefined });

export const load: PageServerLoad = async ({ locals, params }) => {
  try {
    const book = await locals.arabicdiraco.getBookBySlugOrId(params.slug);
    const chapters = book ? await locals.arabicdiraco.getBookChapters(book.id).catch(() => []) : [];
    const at = chapters.findIndex((c) => c.id === params.chapter || String(c.chapterNumber) === params.chapter);
    if (at < 0) error(404, 'This chapter could not be found.');

    const chapter = chapters[at];
    const text = await freeChapterText(book.id, chapter.chapterNumber);
    return {
      book,
      chapters: chapters.map(nameOnly),
      currentChapter: text === undefined ? chapter : { ...chapter, contentHtml: text },
      prevChapter: at > 0 ? nameOnly(chapters[at - 1]) : null,
      nextChapter: at < chapters.length - 1 ? nameOnly(chapters[at + 1]) : null
    };
  } catch (err) {
    if (isHttpError(err)) throw err;
    error(404, 'This chapter could not be found.');
  }
};
