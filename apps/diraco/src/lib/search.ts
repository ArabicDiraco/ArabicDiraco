import type { SiteEntry, SitePageSummary } from '@w1/sdk';
import { entryHref } from './content';

export interface SearchResult {
  title: string;
  kicker: string | null;
  summary: string | null;
  href: string | null;
}

function normalize(text: string | null | undefined): string {
  return (text ?? '').toLocaleLowerCase('en').normalize('NFKD').replace(/[̀-ͯ]/g, '');
}

/** Every word of the query must appear somewhere in the item's text. */
function matches(haystack: string, words: string[]): boolean {
  return words.every((word) => haystack.includes(word));
}

export function queryWords(query: string): string[] {
  return normalize(query).split(/\s+/).filter(Boolean).slice(0, 8);
}

/** Published pages first, then collection entries; only items with all query words. */
export function searchSite(query: string, pages: SitePageSummary[], entries: SiteEntry[]): SearchResult[] {
  const words = queryWords(query);
  if (!words.length) return [];

  const pageResults = pages
    .filter((p) => matches(normalize([p.title, p.kicker].join(' ')), words))
    .map((p) => ({
      title: p.title,
      kicker: p.kicker ?? null,
      summary: null,
      href: p.slug === 'home' ? '/' : `/${p.slug}`
    }));

  const entryResults = entries
    .filter((e) => matches(normalize([e.title, e.kicker, e.summary, e.body].join(' ')), words))
    .map((e) => ({ title: e.title, kicker: e.kicker ?? null, summary: e.summary ?? null, href: entryHref(e) }));

  return [...pageResults, ...entryResults];
}
