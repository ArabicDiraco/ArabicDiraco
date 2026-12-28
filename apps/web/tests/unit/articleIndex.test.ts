import { beforeEach, describe, expect, it, vi } from 'vitest';

/** What was written, a list per time. */
const written = vi.hoisted(() => [] as string[][]);
const db = vi.hoisted(() => ({ fails: false }));
vi.mock('$lib/server/localDb', () => ({
  cacheDb: () => ({
    executeMultiple: async () => undefined,
    execute: async () => ({ rows: [] }),
    batch: async (all: { args: unknown[] }[]) => {
      if (db.fails) throw new Error('busy');
      written.push(all.map((s) => String(s.args[7])));
    }
  })
}));

import type { NewsItem } from '../../src/lib/news/articleView';
import { deleteStoredArticle, indexArticles } from '../../src/lib/server/news/articleStore';
import { articleRouteParts } from '../../src/lib/news/articleView';

const story = (n: number, more: Partial<NewsItem> = {}) =>
  ({ id: `rss-${n}`, slug: '', title: `Story ${n}`, summary: 'What happened.', externalUrl: `https://news.example.com/${n}`, sourceName: 'The Paper', publishedAtUtc: '2026-12-24T08:00:00.000Z', ...more }) as NewsItem;

describe('keeping the stories of the news pages', () => {
  beforeEach(() => {
    written.length = 0;
    db.fails = false;
  });

  it('writes a story once, and again only when it changed', async () => {
    const list = [story(1), story(2), story(3)];
    await indexArticles(list);
    await indexArticles(list);
    expect(written).toEqual([['Story 1', 'Story 2', 'Story 3']]);
    await indexArticles([story(1), story(2, { title: 'Story 2, updated' }), story(3), story(4)]);
    expect(written.slice(1)).toEqual([['Story 2, updated', 'Story 4']]);
  });

  it('writes hundreds in a few goes', async () => {
    await indexArticles(Array.from({ length: 120 }, (_, i) => story(1000 + i)));
    expect(written.map((w) => w.length)).toEqual([50, 50, 20]);
  });

  it('tries again when it did not work, and after a story was deleted', async () => {
    db.fails = true;
    await indexArticles([story(20)]);
    db.fails = false;
    await indexArticles([story(20)]);
    expect(written).toEqual([['Story 20']]);
    const { hash, idNumber } = articleRouteParts(story(20));
    await deleteStoredArticle(hash, idNumber);
    await indexArticles([story(20)]);
    expect(written).toHaveLength(2);
  });
});
