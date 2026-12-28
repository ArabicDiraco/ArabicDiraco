import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearMarketCache } from '../../src/lib/server/markets/cache';
import { getMeeting, listMeetings, meetingsManageable } from '../../src/lib/server/meetings/store';

const event = (url: string, start: string, over: Record<string, unknown> = {}) => ({
  event: {
    api_id: 'evt-abcdef123',
    name: `Meeting ${url}`,
    url,
    start_at: start,
    location_type: 'offline',
    visibility: 'public',
    coordinate: { latitude: 25.13, longitude: 55.22 },
    geo_address_info: { city: 'Dubai', address: 'A cafe', country: 'United Arab Emirates' },
    ...over
  },
  hosts: [{ name: 'Host' }]
});

const listing = [
  event('second', '2027-02-02T10:00:00.000Z'),
  event('first', '2027-01-01T10:00:00.000Z'),
  event('second', '2027-02-02T10:00:00.000Z'),
  event('paris', '2027-01-05T10:00:00.000Z', { coordinate: { latitude: 48.85, longitude: 2.35 } })
];
const cityPage = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
  props: { pageProps: { initialData: { data: { place: { api_id: 'discplace-abc' }, events: listing } } } }
})}</script>`;
const eventPage = `<script type="application/ld+json">${JSON.stringify({ '@type': 'Event', name: 'Meeting first', startDate: '2027-01-01T14:00:00+04:00', description: 'What it is about.' })}</script>`;

describe('meetings without a database', () => {
  let asked: string[];
  beforeEach(() => {
    asked = [];
    vi.stubEnv('TURSO_DATABASE_URL', '');
    vi.stubGlobal('fetch', async (address: string | URL) => {
      const url = String(address);
      asked.push(url);
      if (url === 'https://luma.com/dubai') return new Response(cityPage);
      if (url.startsWith('https://api.lu.ma/')) return Response.json({ entries: [], has_more: false });
      if (url === 'https://luma.com/first') {
        const page = new Response(eventPage);
        Object.defineProperty(page, 'url', { value: url });
        return page;
      }
      return new Response('', { status: 404 });
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    clearMarketCache();
  });

  it('come from Luma: once each, in order, and only around Dubai', async () => {
    const list = await listMeetings();
    expect(list.map((m) => m.slug)).toEqual(['first', 'second']);
    expect(list.every((m) => !m.hidden && m.updatedAt)).toBe(true);
    await listMeetings();
    expect(asked.filter((u) => u.endsWith('/dubai'))).toHaveLength(1);
  });

  it('get their description from their own page', async () => {
    expect((await getMeeting('first'))?.description).toBe('What it is about.');
    // Its page can't be read: the meeting is still there, without the text.
    expect(await getMeeting('second')).toMatchObject({ slug: 'second', description: '' });
    // Not in the list, so Luma isn't asked for it.
    expect(await getMeeting('something-else')).toBeNull();
    expect(asked).not.toContain('https://luma.com/something-else');
  });

  it('have nothing to manage', async () => {
    expect(meetingsManageable()).toBe(false);
    expect(await listMeetings({ all: true })).toEqual([]);
  });
});
