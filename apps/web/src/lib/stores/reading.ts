/**
 * Where someone is in the books they are reading. It stays in their own browser, so it works without an account.
 */
export interface Reading {
  slug: string;
  title: string;
  author: string;
  /** The id of the chapter and what it is called. */
  chapter: string;
  chapterName: string;
  /** How far down that chapter, from 0 to 1. */
  place: number;
  /** How far in the whole book, from 0 to 100. */
  done: number;
  at: string;
}

const KEY = 'arabicdiraco_reading';
const MOST = 30;

const part = (n: unknown, most: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(most, Math.max(0, n)) : 0);

/** What was kept, without anything that isn't a book: other scripts and older versions can write there too. */
export function readReading(text: string | null): Reading[] {
  try {
    const list = JSON.parse(text ?? '[]');
    if (!Array.isArray(list)) return [];
    return list
      .filter((r) => r && [r.slug, r.title, r.chapter].every((v) => typeof v === 'string' && v))
      .map((r) => ({ ...r, author: String(r.author ?? ''), chapterName: String(r.chapterName ?? ''), place: part(r.place, 1), done: part(r.done, 100) }))
      .slice(0, MOST);
  } catch {
    return [];
  }
}

/** The books someone is reading, the last one first. */
export function readingNow(): Reading[] {
  try {
    return readReading(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

function keep(list: Reading[]): void {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list.slice(0, MOST)));
    else localStorage.removeItem(KEY);
  } catch {
    // This browser doesn't let websites keep anything.
  }
}

export const keepPlace = (reading: Omit<Reading, 'at'>): void =>
  keep([{ ...reading, at: new Date().toISOString() }, ...readingNow().filter((r) => r.slug !== reading.slug)]);

export const stopReading = (slug: string): void => keep(readingNow().filter((r) => r.slug !== slug));

export const placeIn = (slug: string): Reading | undefined => readingNow().find((r) => r.slug === slug);

/** How far in the book someone is: the chapters before this one, and their place in this one, by reading time. */
export function doneInBook(chapters: { id: string; estimatedReadMinutes?: number }[], chapter: string, place: number): number {
  const at = chapters.findIndex((c) => c.id === chapter);
  if (at < 0) return 0;
  const length = (c: { estimatedReadMinutes?: number }) => c.estimatedReadMinutes || 1;
  const all = chapters.reduce((sum, c) => sum + length(c), 0);
  const before = chapters.slice(0, at).reduce((sum, c) => sum + length(c), 0);
  return Math.min(100, Math.round((100 * (before + length(chapters[at]) * place)) / all));
}
