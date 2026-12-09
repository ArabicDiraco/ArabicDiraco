import { describe, expect, it } from 'vitest';
import { canManageMeetings, lumaEmbedUrl, lumaSlug, meetingPlace, meetingWhen } from '../../src/lib/meetings/types';
import { fromApiEvent, parseEventPage } from '../../src/lib/server/meetings/luma';

const page = (ld: unknown, extra = '') =>
  `<html><head><script data-cfasync="false" type="application/ld+json" data-next-head="">${JSON.stringify(ld)}</script></head><body>${extra}</body></html>`;

const ld = {
  '@context': 'https://schema.org',
  '@type': 'Event',
  name: 'Founders &amp; Friends <b>Dinner</b>',
  url: 'https://luma.com/8qysrc14',
  eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
  location: { '@type': 'Place', name: 'The Park at 14th', address: { addressLocality: 'Washington', addressCountry: 'US' } },
  image: ['https://images.lumacdn.com/event-covers/x.png'],
  description: 'Join us <em>for</em> dinner.',
  startDate: '2026-12-10T20:00:00.000-05:00',
  endDate: '2026-12-11T02:00:00.000-05:00',
  organizer: [{ '@type': 'Person', name: 'Techsgiving' }, { '@type': 'Person', name: 'Techsgiving' }],
  offers: [{ '@type': 'Offer', price: 0, priceCurrency: 'usd' }]
};

describe('luma links', () => {
  it('accepts event links only', () => {
    expect(lumaSlug('https://luma.com/8qysrc14')).toBe('8qysrc14');
    expect(lumaSlug('lu.ma/my-meetup?tk=1')).toBe('my-meetup');
    expect(lumaSlug('https://www.luma.com/abc123/')).toBe('abc123');
    expect(lumaSlug('https://luma.com/discover')).toBeNull();
    expect(lumaSlug('https://luma.com/user/usr-1')).toBeNull();
    expect(lumaSlug('https://evil.com/8qysrc14')).toBeNull();
    expect(lumaSlug('https://luma.com.evil.com/x1')).toBeNull();
    expect(lumaSlug('javascript:alert(1)')).toBeNull();
    expect(lumaEmbedUrl('evt-abc123')).toBe('https://luma.com/embed/event/evt-abc123/simple');
  });

  it('only editors manage meetings', () => {
    expect(canManageMeetings({ role: 'Admin' })).toBe(true);
    expect(canManageMeetings({ role: 'Editor' })).toBe(true);
    expect(canManageMeetings({ role: 'User' })).toBe(false);
    expect(canManageMeetings(null)).toBe(false);
  });
});

describe('luma event page', () => {
  it('reads the schema.org event and the event id', () => {
    const m = parseEventPage(page(ld, '<script>{"api_id":"evt-ZGeM7Z1g5PYctLO"}</script>'), '8qysrc14')!;
    expect(m.name).toBe('Founders & Friends Dinner');
    expect(m.description).toBe('Join us for dinner.');
    expect(m.lumaEventId).toBe('evt-ZGeM7Z1g5PYctLO');
    expect(m.url).toBe('https://luma.com/8qysrc14');
    expect(m.startAt).toBe('2026-12-11T01:00:00.000Z');
    expect(m.timezone).toBe('-05:00');
    expect(m.coverUrl).toBe('https://images.lumacdn.com/event-covers/x.png');
    expect(m.venue).toBe('The Park at 14th');
    expect(m.city).toBe('Washington');
    expect(m.organizer).toBe('Techsgiving');
    expect(m.priceLabel).toBe('Free');
    expect(m.online).toBe(false);
  });

  it('drops pictures from other hosts and pages that are not events', () => {
    const m = parseEventPage(page({ ...ld, image: 'https://tracker.example.com/p.png' }), 'x1')!;
    expect(m.coverUrl).toBeNull();
    expect(parseEventPage(page({ '@type': 'Organization', name: 'Cal' }), 'x1')).toBeNull();
    expect(parseEventPage('<html></html>', 'x1')).toBeNull();
  });

  it('shows the time where the meeting happens', () => {
    const m = parseEventPage(page(ld), '8qysrc14')!;
    const w = meetingWhen(m);
    expect(w.date).toBe('Thursday, December 10, 2026');
    expect(w.time).toBe('8:00 PM – Dec 11, 2:00 AM');
    expect(w.zone).toBe('GMT−5');
    expect(w.month).toBe('DEC');
    expect(meetingPlace(m)).toBe('The Park at 14th, Washington');
    expect(meetingPlace({ ...m, venue: 'Arlington, VA', city: 'Arlington' })).toBe('Arlington, VA');
  });
});

describe('luma api', () => {
  const event = {
    api_id: 'evt-AbCdEf123456',
    platform: 'luma',
    name: 'Online briefing',
    start_at: '2026-12-15T09:00:00.000Z',
    end_at: '2026-12-15T10:00:00.000Z',
    timezone: 'Europe/Amsterdam',
    url: 'briefing-dec',
    cover_url: 'https://images.lumacdn.com/c.png',
    location_type: 'zoom',
    meeting_url: 'https://zoom.us/j/secret',
    visibility: 'public',
    display_price: null
  };

  it('maps public events and never keeps the meeting link', () => {
    const m = fromApiEvent({ ...event, tags: [] })!;
    expect(m.slug).toBe('briefing-dec');
    expect(m.online).toBe(true);
    expect(m.priceLabel).toBe('Free');
    expect(JSON.stringify(m)).not.toContain('zoom.us');
    expect(meetingWhen(m).time).toBe('10:00 AM – 11:00 AM');
    // older responses wrap the event
    expect(fromApiEvent({ event: { ...event, url: 'https://lu.ma/briefing-dec' } })!.slug).toBe('briefing-dec');
  });

  it('skips private and external events', () => {
    expect(fromApiEvent({ ...event, visibility: 'private' })).toBeNull();
    expect(fromApiEvent({ ...event, platform: 'external' })).toBeNull();
  });
});
