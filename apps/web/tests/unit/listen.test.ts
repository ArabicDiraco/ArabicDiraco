import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audioTracks, count, coverTitle, episodeCover, episodeTrack, howLong, shortDay, showCover, type SiteAudio } from '../../src/lib/listen';
import { matches } from '../../src/lib/search/types';
import { freeBook } from '../../src/lib/server/books/free';
import { siteContent } from '../../src/lib/server/content';
import { beginning, episodeSlug, keyOf, parseShow, seconds, toEpisode, toPodcast } from '../../src/lib/server/listen/feed';
import { findRecordings, recordingOf, recordings } from '../../src/lib/server/listen/recordings';
import shows from '../../src/lib/server/listen/shows.json';
import stations from '../../src/lib/server/listen/stations.json';
import { freeStation, silentOnes } from '../../src/lib/server/listen/stations';
import { passOn } from '../../src/lib/server/pictures';
import { parseVideos } from '../../src/lib/server/watch';
import { keepListening, listeningNow, placeIn, readListening, stopListening } from '../../src/lib/stores/listening';
import type { PlayableTrack } from '../../src/lib/stores/player';
import { channels } from '../../src/lib/tv';

const feed = `<?xml version="1.0"?><rss><channel>
  <title><![CDATA[A Show &amp; More]]></title><link>https://show.example/</link><language>en-GB</language>
  <itunes:author>The Makers</itunes:author><description>About &lt;b&gt;things&lt;/b&gt;.</description>
  <itunes:image href="https://show.example/cover.jpg"/><image><url>https://show.example/small.jpg</url><link>https://other.example/</link></image>
  <item><title>Second</title><guid>two</guid><pubDate>Tue, 22 Dec 2026 06:00:00 GMT</pubDate><itunes:duration>1:02:03</itunes:duration><itunes:episode>2</itunes:episode>
    <description><![CDATA[<p>One.</p><p>Two <script>alert(1)</script></p>]]></description><enclosure url="http://sound.example/2.mp3?a=1&amp;b=2" type="audio/mpeg"/><itunes:image href="https://show.example/two.jpg"/></item>
  <item><title>First</title><guid>one</guid><pubDate>Mon, 21 Dec 2026 06:00:00 GMT</pubDate><itunes:duration>95</itunes:duration><enclosure url="https://sound.example/1.mp3" type="audio/mpeg"/></item>
  <item><title>First again</title><guid>one</guid><pubDate>Mon, 21 Dec 2026 07:00:00 GMT</pubDate><enclosure url="https://sound.example/1.mp3" type="audio/mpeg"/></item>
  <item><title>Only a picture</title><guid>three</guid><pubDate>Mon, 21 Dec 2026 07:00:00 GMT</pubDate><enclosure url="https://sound.example/3.mp4" type="video/mp4"/></item>
  <item><title>No sound</title><guid>four</guid><pubDate>Mon, 21 Dec 2026 07:00:00 GMT</pubDate></item>
</channel></rss>`;

afterEach(() => vi.unstubAllGlobals());

describe('the feed of a podcast', () => {
  it('gives the show and what can be played of it, the newest first', () => {
    const show = parseShow(feed, 60)!;
    expect(show).toMatchObject({ title: 'A Show & More', author: 'The Makers', website: 'https://show.example/', language: 'en', image: 'https://show.example/cover.jpg', complete: true });
    expect(show.episodes.map((e) => e.title)).toEqual(['Second', 'First']);
    expect(show.episodes[0]).toMatchObject({ audio: 'https://sound.example/2.mp3?a=1&b=2', seconds: 3723, number: 2, image: 'https://show.example/two.jpg' });
    expect(show.episodes[0].notes).toContain('One.');
    expect(show.episodes[0].notes).not.toContain('<');
    expect(parseShow(feed, 1)!.complete).toBe(false);
    expect(parseShow(feed, 60, true)!.complete).toBe(false);
    expect(parseShow('<rss><channel><title>Empty</title></channel></rss>', 60)).toBeNull();
  });

  it('reads how long an episode is', () => {
    expect(['3723', '62:03', '1:02:03', '', 'an hour', '1:2:3:4'].map(seconds)).toEqual([3723, 3723, 3723, 0, 0, 0]);
  });

  it('gives an episode an address that stays when its title changes, also in Arabic', () => {
    const slug = episodeSlug({ key: 'abc123', title: 'لماذا تخلّى علماء الإسلام عن عروبتهم؟' });
    expect(slug).toBe('لماذا-تخلى-علماء-الاسلام-عن-عروبتهم-abc123');
    expect(keyOf(slug)).toBe('abc123');
    expect(episodeSlug({ key: 'k', title: 'Café & Co: it’s “new”!' })).toBe('cafe-co-its-new-k');
    expect(episodeSlug({ key: 'k', title: '!!!' })).toBe('k');
  });

  it('shows covers through our own address', () => {
    const show = parseShow(feed, 60)!;
    const podcast = toPodcast('a-show', 'News', show);
    const [second, first] = show.episodes.map((e) => toEpisode('a-show', show, e));
    expect(showCover(podcast)).toBe('/pictures/show/a-show.jpg');
    expect(episodeCover(second, podcast)).toBe(`/pictures/show/a-show/${show.episodes[0].key}.jpg`);
    expect(episodeCover(first, podcast)).toBe('/pictures/show/a-show.jpg');
    expect(podcast.coverImageUrl).toBe('https://show.example/cover.jpg');
    expect(episodeTrack(second, podcast)).toMatchObject({ creator: 'A Show & More', type: 'podcast', streamUrl: 'https://sound.example/2.mp3?a=1&b=2', href: `/podcasts/a-show/episodes/${second.slug}` });
  });

  it('is read no further than needed', async () => {
    const body = () => new ReadableStream({ pull: (c) => c.enqueue(new TextEncoder().encode('é'.repeat(100))) });
    const { text, cut } = await beginning(new Response(body()), 1_000);
    expect(cut).toBe(true);
    expect(text).toBe('é'.repeat(500));
    expect(await beginning(new Response('all'), 1_000)).toEqual({ text: 'all', cut: false });
  });
});

describe('our lists', () => {
  it('have every station, show and channel once, over a safe connection', () => {
    for (const list of [stations, shows, channels, recordings]) expect(new Set(list.map((x) => x.slug)).size).toBe(list.length);
    expect(new Set(stations.map((s) => s.id)).size).toBe(stations.length);
    for (const s of stations) expect(s.stream, s.name).toMatch(/^https:\/\//);
    for (const s of shows) expect(s.feed, s.slug).toMatch(/^https:\/\//);
    for (const c of channels) expect(c.youtube, c.name).toMatch(/^UC[\w-]{22}$/);
  });

  it('have recordings that can be played, and books that are really here', () => {
    expect(recordings.length).toBeGreaterThan(20);
    for (const r of recordings) {
      expect(r.durationSeconds, r.title).toBeGreaterThan(600);
      for (const t of audioTracks(r)) expect(t.streamUrl, r.title).toMatch(/^https:\/\/archive\.org\/download\/[^\s"]+$/);
      for (const slug of r.bookSlugs ?? []) expect(freeBook(slug), slug).toBeDefined();
    }
    expect(recordingOf('the-forerunner')?.slug).toBe('the-madman-and-the-forerunner');
    expect(recordingOf('no-such-book')).toBeUndefined();
    expect(findRecordings({ genre: 'Audiobooks in Arabic', query: 'كليله' }).map((r) => r.slug)).toEqual(['kalila-wa-dimna']);
  });
});

describe('stations that are silent', () => {
  const ours = [
    { id: 'a', stream: 'https://a.example/live' },
    { id: 'b', stream: 'https://b.example/live' }
  ];
  it('are only those whose own address failed', () => {
    expect(silentOnes([{ stationuuid: 'a', url: 'https://a.example/live', lastcheckok: 0 }, { stationuuid: 'b', url: 'https://b.example/live', lastcheckok: 1 }], ours)).toEqual(['a']);
    expect(silentOnes([{ stationuuid: 'a', url: 'https://bad.example/other', lastcheckok: 0 }], ours)).toEqual([]);
    expect(silentOnes([{ stationuuid: 'x', url: undefined, lastcheckok: 0 }, null, 'a'], ours)).toEqual([]);
    expect(silentOnes({ error: 'busy' }, ours)).toEqual([]);
  });

  it('keep their page', async () => {
    const checks = stations.map((s) => ({ stationuuid: s.id, url: s.stream, lastcheckok: s.slug === stations[0].slug ? 0 : 1 }));
    vi.stubGlobal('fetch', async (url: string | URL) => (String(url).includes('radio-browser') ? Response.json(checks) : new Response(null, { status: 503 })));
    expect(await freeStation(stations[0].slug)).toMatchObject({ name: stations[0].name, isLive: false });
    expect(await freeStation(stations[1].slug)).toMatchObject({ isLive: true });
    const live = await siteContent().getRadioStations();
    expect(live).toHaveLength(stations.length - 1);
    expect(await freeStation('nowhere')).toBeUndefined();
  });
});

describe('looking for something in Arabic', () => {
  it('works without the small signs', () => {
    expect(matches('اذاعة', 'إذاعة القرآن الكريم')).toBe(true);
    expect(matches('قران', 'إِذَاعَةُ القُرْآن')).toBe(true);
    expect(matches('العربيه', 'العربيّة ٩٩')).toBe(true);
    expect(matches('قناة', 'إذاعة')).toBe(false);
    expect(matches('alices', 'Alice’s Adventures')).toBe(true);
  });
});

describe('where someone is', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
  });
  const track = (id: string, more: Partial<PlayableTrack> = {}): PlayableTrack => ({ id, title: `T ${id}`, creator: 'C', streamUrl: 'https://x.example/a.mp3', type: 'podcast', durationSeconds: 1800, ...more });

  it('is kept for long things, until the end', () => {
    keepListening(track('a'), 5, 1800);
    keepListening(track('short'), 60, 120);
    keepListening(track('live', { type: 'radio' }), 900, Infinity);
    keepListening(track('loading'), 0, NaN);
    expect(listeningNow()).toEqual([]);
    keepListening(track('a'), 61.7, 1800);
    keepListening(track('b'), 300, 1800);
    expect(listeningNow('podcast').map((l) => [l.track.id, l.at])).toEqual([['b', 300], ['a', 61]]);
    expect(placeIn('a')).toBe(61);
    expect(listeningNow('audio')).toEqual([]);
    keepListening(track('a'), 1790, 1800);
    expect(placeIn('a')).toBe(0);
    stopListening('b');
    expect(store.size).toBe(0);
  });

  it('is one chapter of a book', () => {
    const chapter = (n: number) => track(`book-${n}`, { type: 'audio', href: '/audio/book', whole: 9_000 });
    keepListening(chapter(1), 100, 240);
    keepListening(chapter(1), 230, 240);
    expect(placeIn('book-1')).toBe(230);
    keepListening(chapter(1), 240, 240);
    expect(listeningNow()).toEqual([]);
    keepListening(chapter(1), 100, 240);
    keepListening(chapter(2), 3, 240);
    expect(listeningNow().map((l) => l.track.id)).toEqual(['book-2']);
  });

  it('is only what this website can have put there', () => {
    const good = { track: track('a'), at: 10, of: 100, when: 1 };
    const bad = [null, 7, {}, { ...good, at: 'x' }, { ...good, of: 0 }, { ...good, track: { ...good.track, streamUrl: 'javascript:1' } }, { ...good, track: { ...good.track, href: '//elsewhere.example' } }];
    expect(readListening(JSON.stringify([good, ...bad]))).toEqual([good]);
    expect(readListening('{')).toEqual([]);
    expect(readListening(null)).toEqual([]);
  });
});

describe('the videos of a channel', () => {
  const entry = (id: string, link: string) =>
    `<entry><id>yt:video:${id}</id><yt:videoId>${id}</yt:videoId><title>News &amp; more</title><link rel="alternate" href="${link}"/><published>2026-12-24T01:15:34+00:00</published></entry>`;
  it('are the ordinary ones', () => {
    const xml = `<feed><title>Channel</title>${entry('XpyQLHU-r4o', 'https://www.youtube.com/watch?v=XpyQLHU-r4o')}${entry('VyYPqiEOmwM', 'https://www.youtube.com/shorts/VyYPqiEOmwM')}${entry('"><script>', 'https://www.youtube.com/watch?v=x')}</feed>`;
    expect(parseVideos(xml)).toEqual([{ id: 'XpyQLHU-r4o', title: 'News & more', published: '2026-12-24T01:15:34.000Z' }]);
    expect(parseVideos('<html>Error 503</html>')).toEqual([]);
  });
});

describe('a picture of someone else', () => {
  const answer = (type: string, status = 200, headers: Record<string, string> = {}) =>
    vi.stubGlobal('fetch', async () => new Response('x', { status, headers: { 'content-type': type, 'set-cookie': 'spy=1', ...headers } }));
  it('is passed on when it is one', async () => {
    answer('image/jpeg; charset=binary');
    const res = await passOn('https://show.example/cover.jpg');
    expect([res.status, res.headers.get('content-type'), res.headers.get('set-cookie')]).toEqual([200, 'image/jpeg', null]);
    expect(res.headers.get('netlify-cdn-cache-control')).toContain('durable');
  });
  it('and nothing else is', async () => {
    for (const [type, status, headers] of [['text/html', 200], ['image/svg+xml', 200], ['image/png', 500], ['image/png', 200, { 'content-length': '99000000' }]] as [string, number, Record<string, string>?][]) {
      answer(type, status, headers);
      expect((await passOn('https://show.example/cover.jpg')).status, type).toBe(404);
    }
    answer('image/png');
    expect((await passOn('http://show.example/cover.jpg')).status).toBe(404);
    expect((await passOn(undefined)).status).toBe(404);
  });
});

describe('words about time', () => {
  it('are short', () => {
    expect([30, 240, 3600, 4800, 0, NaN].map(howLong)).toEqual(['1 min', '4 min', '1 hr', '1 hr 20 min', '', '']);
    expect([count(1, 'show'), count(1234, 'show')]).toEqual(['1 show', '1,234 shows']);
    vi.useFakeTimers({ now: Date.parse('2026-12-24T10:00:00Z') });
    expect([shortDay('2026-12-23T22:00:00Z'), shortDay('2025-04-05T00:00:00Z'), shortDay(''), shortDay(undefined)]).toEqual(['Dec 24', 'Apr 5, 2025', '', '']);
    vi.useRealTimers();
  });
  it('and a cover has one name', () => {
    expect(coverTitle('Kalila wa Dimna · كليلة ودمنة')).toBe('كليلة ودمنة');
    expect(coverTitle('The Prophet')).toBe('The Prophet');
    const own: SiteAudio = { id: '7', title: 'Song', artistName: 'Someone', durationSeconds: 200, streamUrl: '', accessTier: 'Free' as SiteAudio['accessTier'], createdAtUtc: '', playCount: 0, slug: '' };
    expect(audioTracks(own)).toMatchObject([{ id: '7', creator: 'Someone', streamUrl: '/api/v1/audio/7/stream', href: '/audio/7' }]);
  });
});
