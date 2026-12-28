import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$env/dynamic/public', () => ({ env: {} }));

import { EXAMPLES, closeness } from '../../src/lib/search/types';
import { siteContent } from '../../src/lib/server/content';
import type { SiteContent } from '../../src/lib/server/content';
import { makers } from '../../src/lib/server/makers';
import { clearMarketCache } from '../../src/lib/server/markets/cache';
import { findChannels, findPages } from '../../src/lib/server/search/suggest';
import { dayNumber, ofTheDay, picksOfToday } from '../../src/lib/server/today';
import { hasPage } from '../routes';

// Nobody else answers: what is here has to work on its own.
beforeEach(() => {
  clearMarketCache();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const show = (n: number) => ({ id: `show-${n}`, slug: `show-${n}`, title: `Show ${n}`, authorName: 'The Makers', website: 'https://www.show.example/', totalEpisodes: 3 });
/** Our own content, with podcasts that answer. */
const withShows = (): SiteContent => {
  const client = siteContent(fetch);
  client.getPodcasts = async () => ({ items: [show(1), show(2), show(3)] as any, totalCount: 3, page: 1, pageSize: 200, totalPages: 1 }) as any;
  return client;
};

describe('something for today', () => {
  it('changes at midnight in Dubai and goes round', () => {
    expect(dayNumber(Date.parse('2026-12-24T19:59:59Z')) + 1).toBe(dayNumber(Date.parse('2026-12-24T20:00:00Z')));
    expect([3, 4, 5, 6].map((day) => ofTheDay(['a', 'b', 'c'], day))).toEqual(['a', 'b', 'c', 'a']);
    expect(ofTheDay([], 3)).toBeUndefined();
  });

  it('has one thing of every kind, each with a page, and others tomorrow', async () => {
    const today = await picksOfToday(withShows(), 100);
    expect(today.map((p) => p.what.replace(/Music/, 'Audiobook'))).toEqual(['Podcast', 'Book', 'Audiobook', 'Radio', 'Live TV']);
    for (const p of today) {
      expect(p.title, p.what).toBeTruthy();
      expect(hasPage(p.href), p.href).toBe(true);
    }
    const tomorrow = await picksOfToday(withShows(), 101);
    today.forEach((p, i) => expect(tomorrow[i].href, p.what).not.toBe(p.href));
  });

  it('never has the same book twice on one day', async () => {
    const client = withShows();
    for (let day = 0; day < 60; day++) {
      const picks = await picksOfToday(client, day);
      const [book, audio] = [picks.find((p) => p.what === 'Book')!, picks.find((p) => p.what === 'Audiobook')];
      if (audio) expect(audio.title, String(day)).not.toBe(book.title);
    }
  });

  it('does without podcasts when they do not answer', async () => {
    expect((await picksOfToday(siteContent(fetch), 100)).map((p) => p.what)).not.toContain('Podcast');
  });
});

describe('who makes it', () => {
  it('names everyone once per group, with their website and a page here that exists', async () => {
    const groups = await makers(withShows());
    expect(groups.map((g) => g.title)).toEqual(['News', 'Podcasts', 'Radio', 'TV', 'Books and recordings', 'Prices and figures', 'Meetings']);
    for (const g of groups) {
      expect(new Set(g.makers.map((m) => m.name)).size, g.title).toBe(g.makers.length);
      for (const m of g.makers) {
        if (m.website) expect(m.website, m.name).toMatch(/^https?:\/\/[^/]+\.[a-z]+/);
        if (m.href) expect(hasPage(m.href), m.href).toBe(true);
      }
    }
  });

  it('leaves out a group with nobody in it', async () => {
    expect((await makers(siteContent(fetch))).map((g) => g.title)).not.toContain('Podcasts');
  });
});

describe('searching', () => {
  it('finds something for every example, also when nobody else answers', async () => {
    const client = siteContent(fetch);
    for (const word of EXAMPLES) {
      const found = await client.search(word);
      const count = [found.books, found.audio, found.radio].reduce((n, list) => n + (list?.length ?? 0), 0) + findChannels(word).length + findPages(word).length;
      expect(count, word).toBeGreaterThan(0);
    }
  });

  it('puts what has that name before what has the words in it', () => {
    expect(['The Prophet', 'The Prophet of Dubai', 'About the prophet', 'Prophet, the', 'Sand and Foam', 'Emma'].map((t) => closeness('the prophet', t, t === 'Sand and Foam' ? 'The author of The Prophet' : ''))).toEqual([5, 4, 3, 2, 1, 0]);
    expect(closeness('', 'Anything')).toBe(0);
  });

  it('knows the pages of the website by other words, also in Arabic', () => {
    for (const [word, href] of [['mortgage', '/homenet/mortgage'], ['dirham', '/markets/currencies'], ['ذهب', '/markets/currencies'], ['راديو', '/radio']]) {
      const pages = findPages(word);
      expect(pages.map((p) => p.href), word).toContain(href);
      for (const p of pages) expect(hasPage(p.href), p.href).toBe(true);
    }
  });
});
