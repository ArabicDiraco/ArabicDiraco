/**
 * TV, books and meetings for the iPhone app (`apps/ios`), served under /api/app. As in `appFeed.ts`: add fields freely,
 * but never rename or remove one.
 */
import type { Book } from '@arabicdiraco/sdk';
import { bookAuthor, chapterNumber, type SiteBook, type SiteChapter } from '$lib/books';
import { meetingPlace, type Meeting } from '$lib/meetings/types';
import { iso, type AppBlock } from '$lib/server/appFeed';
import { plainText, safeUrl } from '$lib/server/news/rss';
import { channelHref, liveOnYouTube, livePlayer, videoOnYouTube, videoPicture, videoPlayer, type Channel, type Video } from '$lib/tv';

export function appChannel(c: Channel) {
  return {
    id: c.slug,
    name: c.name,
    nameArabic: c.also ?? null,
    about: c.about,
    language: c.language,
    playerUrl: livePlayer(c),
    youtubeUrl: liveOnYouTube(c),
    path: channelHref(c)
  };
}

export function appVideo(v: Video) {
  return { id: v.id, title: v.title, publishedAt: iso(v.published), image: videoPicture(v), playerUrl: videoPlayer(v), youtubeUrl: videoOnYouTube(v) };
}

export function appBook(b: Book | SiteBook) {
  const free = (b as SiteBook).free;
  return {
    id: b.id,
    slug: b.slug || b.id,
    title: b.title,
    author: bookAuthor(b),
    translator: free?.translator ?? null,
    summary: b.description || null,
    genre: b.genre || null,
    image: b.coverImageUrl || null,
    year: free?.year ?? null,
    chapters: b.totalChapters ?? 0,
    minutes: b.estimatedReadingTimeMinutes ?? null,
    path: `/books/${b.slug || b.id}`
  };
}

/** `number` is the book's own number of the chapter, `position` its place in the book, to open it with. */
export function appChapter(c: SiteChapter) {
  return { position: c.chapterNumber, number: chapterNumber(c), title: c.title, part: c.part ?? null, minutes: c.estimatedReadMinutes ?? null };
}

const BLOCKS = new Set(['p', 'div', 'section', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'ul', 'ol', 'li', 'table', 'tr', 'hr', 'figure', 'figcaption', 'pre']);

/**
 * A chapter as plain blocks. Books have more than news: quotes of several paragraphs, lines of verse, tables and
 * a pause between two parts ("break").
 */
export function bookBlocks(html: string): { kind: AppBlock['kind'] | 'break'; text: string }[] {
  const blocks: ReturnType<typeof bookBlocks> = [];
  const open: string[] = [];
  let line = '';
  const end = () => {
    // A break between lines of verse stays; the other white space goes.
    const text = line.split('\u0000').map(plainText).filter(Boolean).join('\n').replace(/( ·)+$/, '');
    line = '';
    if (!text) return;
    const kind = open.some((t) => /^h[1-6]$/.test(t)) ? 'heading' : open.includes('blockquote') ? 'quote' : open.includes('li') ? 'item' : 'text';
    blocks.push({ kind, text });
  };
  // The numbers of footnotes lead nowhere in the app.
  const clean = html.replace(/<(script|style|sup)\b[\s\S]*?<\/\1>/gi, '');
  for (const [part, slash, name] of clean.matchAll(/<(\/?)([a-z][a-z0-9]*)\b[^>]*>|[^<]+|</gi)) {
    const tag = name?.toLowerCase();
    if (!tag) line += part;
    else if (tag === 'br') line += '\u0000';
    else if (tag === 'td' || tag === 'th') line += slash ? ' · ' : '';
    else if (BLOCKS.has(tag)) {
      end();
      if (tag === 'hr') {
        if (blocks.length && blocks.at(-1)?.kind !== 'break') blocks.push({ kind: 'break', text: '' });
      } else if (!slash) open.push(tag);
      else if (open.includes(tag)) open.length = open.lastIndexOf(tag);
    }
  }
  end();
  if (blocks.at(-1)?.kind === 'break') blocks.pop();
  return blocks;
}

export function appMeeting(m: Meeting) {
  return {
    id: m.slug,
    name: m.name,
    summary: m.description.trim() || null,
    startAt: iso(m.startAt),
    endAt: m.endAt ? iso(m.endAt) : null,
    /** A name the iPhone knows: Asia/Dubai or GMT+0400. */
    timeZone: m.timezone ? m.timezone.replace(/^([+-]\d{2}):(\d{2})$/, 'GMT$1$2') : null,
    image: m.coverUrl ? safeUrl(m.coverUrl, true) ?? null : null,
    place: meetingPlace(m),
    online: m.online,
    organizer: m.organizer,
    price: m.priceLabel,
    latitude: m.latitude,
    longitude: m.longitude,
    /** Where people sign up. */
    url: safeUrl(m.url, true) ?? null,
    path: `/meetings/${m.slug}`
  };
}
