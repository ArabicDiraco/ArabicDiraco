import { afterEach, describe, expect, it, vi } from 'vitest';
import { bookYear, chapterName, readingTime } from '../../src/lib/books';
import { findFreeBooks, freeBook, freeBooks, freeChapters, freeChapterText } from '../../src/lib/server/books/free';
import { joined, siteContent } from '../../src/lib/server/content';
import { doneInBook, keepPlace, placeIn, readReading, readingNow, stopReading } from '../../src/lib/stores/reading';

const TAGS = new Set('p blockquote em strong i b br hr ul ol li h3 h4 h5 h6 cite q sup sub a table thead tbody tfoot tr th td caption dl dt dd'.split(' '));

describe('the free books', () => {
  it('have every chapter, with only the simple tags the reader knows', async () => {
    expect(freeBooks.length).toBeGreaterThan(15);
    expect(new Set(freeBooks.map((b) => b.slug)).size).toBe(freeBooks.length);
    for (const book of freeBooks) {
      const chapters = freeChapters(book.slug)!;
      expect(chapters.length).toBe(book.totalChapters);
      for (const chapter of chapters) {
        const text = await freeChapterText(book.id, chapter.chapterNumber);
        const where = `${book.slug} ${chapter.chapterNumber}`;
        expect(text?.length, where).toBeGreaterThan(20);
        for (const [, name, rest] of text!.matchAll(/<\/?([a-z0-9]+)([^>]*)>/g)) {
          expect(TAGS.has(name), `${where}: <${name}>`).toBe(true);
          expect(rest.replace(/ (class="(verse|notes)"|lang="[\w-]+"|id="(ref|note)-\d+"|href="#(ref|note)-\d+"|aria-label="[\w ]+")/g, ''), where).toBe('');
        }
      }
      expect(await freeChapterText(book.id, chapters.length + 1)).toBeUndefined();
    }
  });

  it('are found by genre and by words, also without the accents', () => {
    expect(findFreeBooks({ genre: 'Poetry' }).map((b) => b.slug)).toContain('the-prophet');
    expect(findFreeBooks({ genre: 'Poetry' }).every((b) => b.genre === 'Poetry')).toBe(true);
    expect(findFreeBooks({ query: 'rubaiyat khayyam' }).map((b) => b.slug)).toEqual(['the-rubaiyat']);
    expect(findFreeBooks({ query: 'nothing like this' })).toEqual([]);
    expect(freeBook('the-prophet')?.id).toBe('free-the-prophet');
    expect(freeBook('free-the-prophet')?.slug).toBe('the-prophet');
    expect(freeBook('__proto__')).toBeUndefined();
  });

  it('are what the pages get when there is no API', async () => {
    const client = siteContent();
    const first = await client.getBooks({ page: 1, pageSize: 5 });
    expect(first.items).toHaveLength(5);
    expect(first.totalCount).toBe(freeBooks.length);
    const second = await client.getBooks({ page: 2, pageSize: 5 });
    expect(second.items[0].slug).toBe(freeBooks[5].slug);
    expect((await client.getBookBySlugOrId('meditations')).title).toBe('Meditations');
    const chapters = await client.getBookChapters('free-meditations');
    expect(chapters).toHaveLength(12);
    expect(chapters[0].contentHtml).toBeUndefined();
    await expect(client.getBookBySlugOrId('no-such-book')).rejects.toThrow();
  });
});

describe('two lists after each other', () => {
  const free = ['a', 'b', 'c', 'd'];
  it('start with our own', () => {
    expect(joined({ items: ['1', '2'], totalCount: 2 }, free, 1, 3)).toEqual({ items: ['1', '2', 'a'], totalCount: 6 });
    expect(joined({ items: [], totalCount: 2 }, free, 2, 3)).toEqual({ items: ['b', 'c', 'd'], totalCount: 6 });
    expect(joined({ items: ['1', '2', '3'], totalCount: 3 }, free, 1, 3)).toEqual({ items: ['1', '2', '3'], totalCount: 7 });
    expect(joined({ items: [], totalCount: 0 }, free, 3, 3)).toEqual({ items: [], totalCount: 4 });
  });
});

describe('what the pages say about a book', () => {
  it('names a chapter the way the book does', () => {
    const [first, second] = freeChapters('treasure-island')!;
    expect(chapterName(first)).toBe('Chapter 1: At the Admiral Benbow');
    expect(second.part).toBe('The Old Buccaneer');
    expect(chapterName(freeChapters('pride-and-prejudice')![2])).toBe('Chapter 3');
    expect(chapterName({ id: 'x', bookId: 'y', chapterNumber: 4, title: 'Ours', createdAtUtc: '' })).toBe('Chapter 4: Ours');
  });

  it('says how long it takes and how old it is', () => {
    expect([0.4, 1, 40, 59.6, 100, 460].map(readingTime)).toEqual(['1 minute', '1 minute', '40 minutes', '60 minutes', 'about 2 hours', 'about 8 hours']);
    expect(bookYear(1923)).toBe('First published in 1923');
    expect(bookYear(180)).toBe('Written around the year 180');
  });
});

describe('where someone is in a book', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k)
  });
  afterEach(() => store.clear());

  const reading = { slug: 'a', title: 'A', author: 'Writer', chapter: '2', chapterName: 'Chapter 2', place: 0.5, done: 30 };

  it('keeps the last book first, and one place a book', () => {
    keepPlace(reading);
    keepPlace({ ...reading, slug: 'b' });
    keepPlace({ ...reading, chapter: '3' });
    expect(readingNow().map((r) => [r.slug, r.chapter])).toEqual([['a', '3'], ['b', '2']]);
    expect(placeIn('a')?.chapter).toBe('3');
    stopReading('a');
    stopReading('b');
    expect(store.size).toBe(0);
  });

  it('is not upset by something else in the same place', () => {
    expect(readReading('not json')).toEqual([]);
    expect(readReading('{"slug":"a"}')).toEqual([]);
    expect(readReading(JSON.stringify([null, 4, { slug: 'a' }, { slug: 'a', title: 'A', chapter: '1', place: 9, done: 'x' }]))).toEqual([
      { slug: 'a', title: 'A', author: '', chapter: '1', chapterName: '', place: 1, done: 0 }
    ]);
  });

  it('counts long chapters for more than short ones', () => {
    const chapters = [{ id: '1', estimatedReadMinutes: 10 }, { id: '2', estimatedReadMinutes: 30 }, { id: '3' }];
    expect(doneInBook(chapters, '1', 0)).toBe(0);
    expect(doneInBook(chapters, '2', 0.5)).toBe(61);
    expect(doneInBook(chapters, '3', 1)).toBe(100);
    expect(doneInBook(chapters, 'other', 1)).toBe(0);
  });
});
