import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BlobsServer } from '@netlify/blobs/server';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArabicDiracoClient } from '@arabicdiraco/sdk';

// The way it is on Netlify: no folder to keep a database in.
vi.mock('$lib/server/localDb', () => ({
  cacheDb: () => {
    throw new Error('read-only');
  },
  lastingDb: () => {
    throw new Error('read-only');
  }
}));

import { articleRouteParts } from '$lib/news/articleView';
import { EXCERPT_LENGTH, excerpt } from '$lib/news/excerpt';
import { cachedForAll, clearMarketCache } from '$lib/server/markets/cache';
import { loadStory } from '$lib/server/news/story';
import { readShared, writeShared } from '$lib/server/shared';

const link = 'https://news.example.com/dubai-opens-bridge';
const text = 'The bridge opened to traffic on Tuesday after three years of work. '.repeat(12);
const feed = (withStory: boolean) => `<rss xmlns:media="http://search.yahoo.com/mrss/"><channel>${
  withStory
    ? `<item><title>Dubai opens a bridge</title><link>${link}</link><description>${text}</description>
       <pubDate>${new Date().toUTCString()}</pubDate><media:content url="https://img.example.com/b.jpg" medium="image"/></item>`
    : ''
}</channel></rss>`;
const { hash, idNumber } = articleRouteParts({ id: 'x', slug: '', externalUrl: link });

const offline = () => Promise.reject(new Error('offline'));
const api = { getNews: offline, getArticleBySlugOrId: offline, getComments: offline } as unknown as ArabicDiracoClient;

const realFetch = globalThis.fetch;
let blobs: BlobsServer;
let context = '';
let inFeed = true;
/** What the server does after it has answered. */
let later: Promise<unknown>[] = [];

beforeAll(async () => {
  blobs = new BlobsServer({ directory: mkdtempSync(join(tmpdir(), 'blobs-')), token: 'test' });
  const { port } = await blobs.start();
  const edgeURL = `http://localhost:${port}`;
  context = Buffer.from(JSON.stringify({ edgeURL, uncachedEdgeURL: edgeURL, siteID: 'site', token: 'test' })).toString('base64');
});
afterAll(() => blobs.stop());

beforeEach(() => {
  clearMarketCache();
  inFeed = true;
  later = [];
  vi.stubGlobal('Netlify', { context: { waitUntil: (work: Promise<unknown>) => later.push(work) } });
  // Only the publishers are made up; the storage is really asked.
  vi.stubGlobal('fetch', (input: string | URL, init?: RequestInit) =>
    String(input).startsWith('http://localhost') ? realFetch(input, init) : Promise.resolve(new Response(feed(inFeed)))
  );
});
afterEach(() => {
  delete process.env.NETLIFY_BLOBS_CONTEXT;
  vi.unstubAllGlobals();
});

describe('a story on a server that keeps no files', () => {
  it('comes from the feeds', async () => {
    const story = await loadStory(hash, idNumber, api);
    expect(story?.article.title).toBe('Dubai opens a bridge');
    expect(story?.article.summary).toContain('three years of work');
    expect(await loadStory('aaaaaaaaaa', '12345678', api)).toBeNull();
  });

  it('keeps working after the publisher dropped it, once someone opened it', async () => {
    process.env.NETLIFY_BLOBS_CONTEXT = context;
    await loadStory(hash, idNumber, api);
    await Promise.all(later);
    expect(await readShared('news', `story/${hash}/${idNumber}`)).toMatchObject({ title: 'Dubai opens a bridge' });
    inFeed = false;
    clearMarketCache();
    expect((await loadStory(hash, idNumber, api))?.article.title).toBe('Dubai opens a bridge');
  });
});

describe('a story by another publisher', () => {
  it('shows a beginning and where to read the rest, never the whole text', async () => {
    const { article } = (await loadStory(hash, idNumber, api))!;
    expect(text.length).toBeGreaterThan(EXCERPT_LENGTH);
    expect(article.content!.length).toBeLessThanOrEqual(EXCERPT_LENGTH);
    expect(article.content!.endsWith('.')).toBe(true);
    expect(article.externalUrl).toBe(link);
    expect(article.readingTimeMinutes).toBeUndefined();
  });

  it('is cut off after a sentence, or after a word when the sentence is too long', () => {
    expect(excerpt('Short.')).toBe('Short.');
    expect(excerpt('One two three. Four five six.', 20)).toBe('One two three.');
    expect(excerpt('one two three four five', 12)).toBe('one two…');
    expect(excerpt(null)).toBe('');
  });
});

describe('storage shared by all copies of the server', () => {
  it('does nothing outside Netlify', async () => {
    expect(await writeShared('news', 'a', 1)).toBe(false);
    expect(await readShared('news', 'a')).toBeNull();
  });

  it('gives a new copy what another one fetched, and the old answer when the provider is down', async () => {
    process.env.NETLIFY_BLOBS_CONTEXT = context;
    const load = vi.fn().mockResolvedValueOnce([1, 2]).mockRejectedValue(new Error('429'));
    expect(await cachedForAll('coins', 60_000, load)).toEqual([1, 2]);
    await Promise.all(later);
    clearMarketCache();
    expect(await cachedForAll('coins', 60_000, load)).toEqual([1, 2]);
    expect(load).toHaveBeenCalledTimes(1);
    // Too old to be fresh, and the provider refuses.
    clearMarketCache();
    expect(await cachedForAll('coins', 0, load)).toEqual([1, 2]);
    expect(load).toHaveBeenCalledTimes(2);
    clearMarketCache();
    await expect(cachedForAll('other', 0, load)).rejects.toThrow('429');
  });
});
