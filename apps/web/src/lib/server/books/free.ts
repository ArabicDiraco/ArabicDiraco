/**
 * The free books: classics whose copyright has ended, made ready by `scripts/make-library.py`.
 * The list is always at hand; the text of a book is only loaded when someone opens it.
 */
import type { SiteBook, SiteChapter } from '$lib/books';
import list from './library/index.json';

interface Listed {
  slug: string;
  title: string;
  author: string;
  translator?: string;
  year: number;
  genre: string;
  about: string;
  source: string;
  chapters: { title: string; words: number; number?: number; part?: string }[];
}

const texts = import.meta.glob<string[]>('./library/text/*.json', { import: 'default' });
const ID = 'free-';
const WORDS_A_MINUTE = 230;
const ADDED = '2026-12-23T00:00:00.000Z';

const minutes = (words: number) => Math.max(1, Math.round(words / WORDS_A_MINUTE));

const listed = list as Listed[];

export const freeBooks: SiteBook[] = listed.map((b) => ({
  id: ID + b.slug,
  slug: b.slug,
  title: b.title,
  description: b.about,
  authorNames: b.author,
  author: b.author,
  language: 'en',
  genre: b.genre,
  format: 'Document',
  totalChapters: b.chapters.length,
  estimatedReadingTimeMinutes: minutes(b.chapters.reduce((sum, c) => sum + c.words, 0)),
  readCount: 0,
  likeCount: 0,
  accessTier: 'Free',
  createdAtUtc: ADDED,
  free: { year: b.year, translator: b.translator, source: b.source }
}));

/** Capitals and accents don't matter: "rubaiyat" finds "Rubáiyát". */
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').toLowerCase();

export function findFreeBooks({ genre, query }: { genre?: string; query?: string } = {}): SiteBook[] {
  const words = plain(query ?? '').split(/\s+/).filter(Boolean);
  return freeBooks.filter((b) => {
    if (genre && b.genre !== genre) return false;
    const text = plain(`${b.title} ${b.authorNames} ${b.free?.translator ?? ''} ${b.genre} ${b.description}`);
    return words.every((w) => text.includes(w));
  });
}

const entry = (idOrSlug: string) => listed.find((b) => b.slug === (idOrSlug.startsWith(ID) ? idOrSlug.slice(ID.length) : idOrSlug));

export function freeBook(idOrSlug: string): SiteBook | undefined {
  const found = entry(idOrSlug);
  return found && freeBooks.find((b) => b.slug === found.slug);
}

/** The chapters without their text. The id of a chapter is its place in the book, so links stay short. */
export function freeChapters(idOrSlug: string): SiteChapter[] | undefined {
  const found = entry(idOrSlug);
  return found?.chapters.map((c, i) => ({
    id: String(i + 1),
    bookId: ID + found.slug,
    chapterNumber: i + 1,
    ownNumber: c.number ?? null,
    part: c.part,
    title: c.title,
    estimatedReadMinutes: minutes(c.words),
    createdAtUtc: ADDED
  }));
}

export async function freeChapterText(idOrSlug: string, chapterNumber: number): Promise<string | undefined> {
  const found = entry(idOrSlug);
  const load = found && texts[`./library/text/${found.slug}.json`];
  return load ? (await load())[chapterNumber - 1] : undefined;
}
