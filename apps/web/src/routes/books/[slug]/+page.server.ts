import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { audioHref } from '$lib/listen';
import { recordingOf } from '$lib/server/listen/recordings';
import { getContentSocial } from '$lib/server/socialStore';

export const load: PageServerLoad = async ({ locals, params }) => {
  try {
    const book = await locals.arabicdiraco.getBookBySlugOrId(params.slug);
    if (!book) {
      throw error(404, { message: 'Book not found', code: 'NOT_FOUND' } as any);
    }

    const [chapters, progress, social] = await Promise.all([
      locals.arabicdiraco
        .getBookChapters(book.id)
        // This page shows the names only.
        .then((list) => list.map((c) => ({ ...c, content: undefined, contentHtml: undefined, contentMarkdown: undefined })))
        .catch(() => []),
      locals.user ? locals.arabicdiraco.getReadingProgress(book.id).catch(() => null) : null,
      getContentSocial('Book', book.id, locals.user?.id).catch(() => ({
        likeCount: 0,
        isLiked: false,
        isSaved: false,
        shareCount: 0
      }))
    ]);

    const recording = recordingOf(book.slug);
    return {
      book,
      chapters,
      progress,
      social,
      // The same book read aloud.
      listen: recording ? audioHref(recording) : null
    };
  } catch (err: unknown) {
    if ((err as any)?.status === 404) throw err;
    throw error(404, { message: 'The requested book could not be found.', code: 'NOT_FOUND' } as any);
  }
};
