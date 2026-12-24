import type { SiteAudio } from '$lib/listen';
import { matches } from '$lib/search/types';
import list from './recordings.json';

/**
 * Recordings that belong to everyone: books read aloud by the volunteers of LibriVox and music whose players gave it away.
 * They are kept by the Internet Archive, and `scripts/make-recordings.mjs` writes the list.
 */
interface Listed {
  slug: string;
  title: string;
  /** Who wrote it. */
  by: string;
  /** Who reads or plays it. */
  performer?: string;
  about: string;
  genre: string;
  /** Its name at the Internet Archive. */
  item: string;
  /** The same book on this website, to read; two when they are read one after the other. */
  books?: string[];
  /** Title, seconds and file name of each part. */
  parts: [string, number, string][];
}

const listed = list as unknown as Listed[];
const ID = 'recording-';
const ADDED = '2026-12-23T00:00:00.000Z';

export const recordings: SiteAudio[] = listed.map((r) => {
  const parts = r.parts.map(([title, seconds, file]) => ({
    title,
    seconds,
    url: `https://archive.org/download/${r.item}/${file.split('/').map(encodeURIComponent).join('/')}`
  }));
  return {
    id: ID + r.slug,
    slug: r.slug,
    title: r.title,
    artistName: r.by,
    artist: r.by,
    performer: r.performer,
    description: r.about,
    genre: r.genre,
    durationSeconds: parts.reduce((sum, p) => sum + p.seconds, 0),
    playCount: 0,
    streamUrl: parts[0].url,
    accessTier: 'Free' as SiteAudio['accessTier'],
    createdAtUtc: ADDED,
    website: `https://archive.org/details/${r.item}`,
    bookSlugs: r.books,
    parts: parts.length > 1 ? parts : undefined
  };
});

export function findRecordings({ genre, query = '' }: { genre?: string; query?: string } = {}): SiteAudio[] {
  return recordings.filter(
    (r) => (!genre || r.genre === genre) && matches(query, `${r.title} ${r.artistName} ${r.performer ?? ''} ${r.genre} ${r.description}`)
  );
}

/** The recording of a book on this website. */
export const recordingOf = (book: string): SiteAudio | undefined => recordings.find((r) => r.bookSlugs?.includes(book));

export const recording = (idOrSlug: string): SiteAudio | undefined => recordings.find((r) => r.slug === idOrSlug || r.id === idOrSlug);

/** Without the parts, for lists. */
export const listedOnly = ({ parts: _parts, ...rest }: SiteAudio): SiteAudio => rest;
