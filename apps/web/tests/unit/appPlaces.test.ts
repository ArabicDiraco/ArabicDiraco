import { describe, expect, it } from 'vitest';
import type { Meeting } from '$lib/meetings/types';
import { appBook, appChannel, appChapter, appMeeting, bookBlocks } from '$lib/server/appPlaces';
import { freeBooks, freeChapters, freeChapterText } from '$lib/server/books/free';
import { channels } from '$lib/tv';

const meeting: Meeting = {
  slug: 'abc', lumaEventId: null, url: 'https://luma.com/abc', name: 'Coffee', description: '', startAt: '2026-12-31T16:00:00Z', endAt: null,
  timezone: '+04:00', coverUrl: 'http://x.y/a.png', online: false, venue: 'Kairos', city: 'Dubai', country: 'United Arab Emirates', organizer: null,
  priceLabel: 'Free', latitude: 25.1, longitude: 55.2, source: 'api', hidden: false, updatedAt: '2026-12-29T00:00:00Z'
};

describe('app places', () => {
  it('gives every channel a player and a page', () => {
    for (const c of channels.map(appChannel)) {
      expect(c.playerUrl).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/live_stream\?channel=UC/);
      expect(c.path).toBe(`/tv/${c.id}`);
    }
  });

  it('turns a chapter into blocks without losing text', () => {
    expect(
      bookBlocks('<h3>I</h3><hr><p>One<sup>1</sup> &amp; two</p><hr><blockquote><p>First<br>second</p><p>Third</p></blockquote><ul><li><p>Item</p></li></ul><table><tr><td>a</td><td>b</td></tr></table><p>5 < 6</p><hr>')
    ).toEqual([
      { kind: 'heading', text: 'I' },
      { kind: 'break', text: '' },
      { kind: 'text', text: 'One & two' },
      { kind: 'break', text: '' },
      { kind: 'quote', text: 'First\nsecond' },
      { kind: 'quote', text: 'Third' },
      { kind: 'item', text: 'Item' },
      { kind: 'text', text: 'a · b' },
      { kind: 'text', text: '5 < 6' }
    ]);
  });

  it('has the text of every chapter of the free books', async () => {
    for (const book of freeBooks) {
      const chapters = freeChapters(book.id)!;
      expect(appBook(book)).toMatchObject({ slug: book.slug, chapters: chapters.length });
      for (const c of chapters) {
        const html = (await freeChapterText(book.id, c.chapterNumber))!;
        const words = (s: string) => s.replace(/\s|·/g, '').length;
        const kept = words(bookBlocks(html).map((b) => b.text).join(''));
        const plain = words(html.replace(/<sup\b[\s\S]*?<\/sup>/g, '').replace(/<[^>]*>/g, '').replace(/&(#\w+|\w+);/g, '_'));
        expect(Math.abs(kept - plain), `${book.slug} ${c.chapterNumber}`).toBeLessThan(plain * 0.01 + 3);
        expect(appChapter(c).position).toBe(c.chapterNumber);
      }
    }
  });

  it('writes meetings the way the iPhone reads them', () => {
    expect(appMeeting(meeting)).toMatchObject({
      startAt: '2026-12-31T16:00:00.000Z', timeZone: 'GMT+0400', image: null, summary: null, place: 'Kairos, Dubai', url: 'https://luma.com/abc', path: '/meetings/abc'
    });
    expect(appMeeting({ ...meeting, timezone: 'Asia/Dubai' }).timeZone).toBe('Asia/Dubai');
  });
});
