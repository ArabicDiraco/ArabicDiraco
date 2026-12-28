import type { Book, BookChapter } from '@arabicdiraco/sdk';

/** A book as the website shows it. `free` is there for the classics that everyone can read here. */
export type SiteBook = Book & { free?: { year: number; translator?: string; source: string } };

/** `ownNumber` is the number the book itself gives a chapter; an introduction or a poem has none. */
export type SiteChapter = BookChapter & { ownNumber?: number | null; part?: string };

export const GENRES = ['Fiction', 'Poetry', 'Philosophy', 'History', 'Economics'];

export const bookAuthor = (b: Pick<Book, 'author' | 'authorNames' | 'creator'>) =>
  b.author || b.authorNames || b.creator?.displayName || 'Unknown writer';

export const chapterNumber = (c: SiteChapter): number | null => (c.ownNumber === undefined ? c.chapterNumber : c.ownNumber);

/** "Chapter 3: The Black Spot", "Chapter 3" or "Introduction". */
export function chapterName(c: SiteChapter): string {
  const n = chapterNumber(c);
  return n === null ? c.title : `Chapter ${n}: ${c.title}`;
}

/** "40 minutes", "about 3 hours". */
export function readingTime(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} ${Math.round(minutes) <= 1 ? 'minute' : 'minutes'}`;
  const hours = Math.round(minutes / 60);
  return `about ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}

/** "First published in 1923", or for the ancient ones "Written around the year 180". */
export const bookYear = (year: number) => (year < 1000 ? `Written around the year ${year}` : `First published in ${year}`);
