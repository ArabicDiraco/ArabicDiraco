import { ArabicDiracoClient, type Book, type BookChapter } from '@arabicdiraco/sdk';
import { apiConfigured, apiOptions } from '$lib/server/api';
import { findFreeBooks, freeBook, freeChapters } from '$lib/server/books/free';

/**
 * What the pages read: first what our own API has, then the free books everyone gets. Every page, the search, the
 * sitemap and the app ask here, so nothing has to know where something comes from.
 */
export class SiteContent extends ArabicDiracoClient {
  override async getBooks(params: { genre?: string; query?: string; page?: number; pageSize?: number } = {}): Promise<{ items: Book[]; totalCount: number }> {
    const { page = 1, pageSize = 18 } = params;
    const own = apiConfigured() ? await super.getBooks(params).catch(() => none) : none;
    return joined(own, findFreeBooks(params), page, pageSize);
  }

  override async getBookBySlugOrId(identifier: string): Promise<Book> {
    return freeBook(identifier) ?? super.getBookBySlugOrId(identifier);
  }

  /** For the free books without the text, which is one page at a time: see `freeChapterText`. */
  override async getBookChapters(bookId: string): Promise<BookChapter[]> {
    return freeChapters(bookId) ?? super.getBookChapters(bookId);
  }
}

export const siteContent = (fetchImpl?: typeof fetch) => new SiteContent(apiOptions(fetchImpl));

const none = { items: [] as never[], totalCount: 0 };

/** One page of two lists after each other: our own, which came as a page already, and then the free ones. */
export function joined<T>(own: { items: T[]; totalCount: number }, free: T[], page: number, pageSize: number): { items: T[]; totalCount: number } {
  const start = (page - 1) * pageSize;
  const from = Math.max(0, start - own.totalCount);
  const items = own.items.concat(free.slice(from, from + Math.max(0, pageSize - own.items.length)));
  return { items, totalCount: own.totalCount + free.length };
}
