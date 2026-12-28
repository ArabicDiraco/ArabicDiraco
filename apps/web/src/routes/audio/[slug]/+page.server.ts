import { error } from '@sveltejs/kit';
import type { SiteAudio } from '$lib/listen';
import { freeBook } from '$lib/server/books/free';
import { findRecordings, listedOnly } from '$lib/server/listen/recordings';
import { getContentSocial } from '$lib/server/socialStore';
import type { PageServerLoad } from './$types';

const NOTHING = { likeCount: 0, isLiked: false, isSaved: false, shareCount: 0 };

export const load: PageServerLoad = async ({ locals, params }) => {
  const track = (await locals.arabicdiraco.getAudioTrackById(params.slug).catch(() => null)) as SiteAudio | null;
  if (!track) error(404, 'We don’t have this recording.');

  const [comments, social] = await Promise.all([
    track.website ? [] : locals.arabicdiraco.getComments(track.id, 'AudioTrack').catch(() => []),
    getContentSocial('AudioTrack', track.id, locals.user?.id).catch(() => NOTHING)
  ]);

  const books = (track.bookSlugs ?? []).flatMap((slug) => {
    const book = freeBook(slug);
    return book ? [{ slug, title: book.title }] : [];
  });

  // By the same writer first, then others of its kind.
  const more = findRecordings()
    .filter((r) => r.id !== track.id && (r.artistName === track.artistName || r.genre === track.genre))
    .sort((a, b) => Number(b.artistName === track.artistName) - Number(a.artistName === track.artistName))
    .slice(0, 5)
    .map(listedOnly);

  return { track, comments, social, books, more };
};
