import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NewsItem } from '$lib/news/articleView';
import { appEpisode, appStation, appStory, articleBlocks } from '$lib/server/appFeed';

const base = { id: '1', slug: 'dhow', title: 'Dhow', summary: 'S', authorName: 'Sara', isBreakingNews: false, publishedAtUtc: '2026-12-22T10:00:00Z' } as NewsItem;

describe('app feed', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('gives our stories a slug and outside stories their publisher link', () => {
    expect(appStory(base)).toMatchObject({ slug: 'dhow', sourceUrl: null, source: 'Sara' });
    const out = appStory({ ...base, externalUrl: 'https://example.com/a', sourceName: 'BBC News' });
    expect(out).toMatchObject({ slug: null, sourceUrl: 'https://example.com/a', source: 'BBC News' });
    expect(out.path).toMatch(/^\/article\/[a-f0-9]+\/\d+$/);
  });

  it('turns HTML into plain blocks', () => {
    expect(articleBlocks({ bodyHtml: '<h2>One</h2><p>A <b>bold</b> &amp; plain</p><script>x()</script><ul><li>Item</li></ul><blockquote>Said</blockquote>' })).toEqual([
      { kind: 'heading', text: 'One' },
      { kind: 'text', text: 'A bold & plain' },
      { kind: 'item', text: 'Item' },
      { kind: 'quote', text: 'Said' }
    ]);
  });

  it('turns Markdown and plain text into blocks', () => {
    expect(articleBlocks({ bodyMarkdown: '# Top\n\nSee [the port](https://x.y) **now**\n\n- a\n- b' }).map((b) => `${b.kind}:${b.text}`)).toEqual([
      'heading:Top',
      'text:See the port now',
      'item:a',
      'item:b'
    ]);
    expect(articleBlocks({})).toEqual([]);
  });

  it('only hands out https audio', () => {
    expect(appStation({ id: 'r', name: 'R', streamUrl: 'http://x.y/a' } as never).streamUrl).toBeNull();
    const episode = { id: 'e1', title: 'E' } as never;
    vi.stubEnv('PUBLIC_ARABICDIRACO_API_URL', '');
    expect(appEpisode(episode).streamUrl).toBeNull();
    vi.stubEnv('PUBLIC_ARABICDIRACO_API_URL', 'https://api.example.com/');
    expect(appEpisode(episode).streamUrl).toBe('https://api.example.com/api/v1/episodes/e1/audio');
  });
});
