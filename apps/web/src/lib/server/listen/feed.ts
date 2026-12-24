import type { SiteEpisode, SitePodcast } from '$lib/listen';
import { attr, extractFeedParagraphs, hashId, plainText, safeUrl, tag } from '$lib/server/news/rss';

/**
 * Reads the feed a podcast maker publishes for podcast apps: the show and its newest episodes. The sound stays with the
 * maker; players get their address, so they also see who listens.
 */
export interface FeedShow {
  title: string;
  description: string;
  author: string;
  image?: string;
  website?: string;
  language?: string;
  episodes: FeedEpisode[];
  /** False when the feed has more episodes than we keep. */
  complete: boolean;
}

export interface FeedEpisode {
  key: string;
  title: string;
  notes: string;
  audio: string;
  image?: string;
  seconds: number;
  number: number;
  season: number;
  published: string;
  website?: string;
}

const NOTES = 1_600;

/** "3723", "62:03" or "1:02:03". */
export function seconds(raw: string): number {
  const parts = raw.trim().split(':').map(Number);
  if (!raw.trim() || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  return Math.round(parts.reduce((sum, n) => sum * 60 + n, 0));
}

function shorten(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : text;
}

const whole = (raw: string) => (/^\d{1,5}$/.test(raw.trim()) ? Number(raw) : 0);
const picture = (xml: string) => safeUrl(attr(xml.match(/<itunes:image\b[^>]*>/i)?.[0] ?? '', 'href'), true);

/** `cut` says that the feed was longer than what was read. Returns null when there is nothing to play in it. */
export function parseShow(xml: string, max: number, cut = false): FeedShow | null {
  const start = xml.search(/<item\b/i);
  if (start < 0) return null;
  const head = xml.slice(0, start);
  const items = xml.slice(start).match(/<item\b[\s\S]*?<\/item>/gi) ?? [];

  const seen = new Set<string>();
  const episodes: FeedEpisode[] = [];
  for (const item of items) {
    const sound = item.match(/<enclosure\b[^>]*>/i)?.[0] ?? '';
    const audio = safeUrl(attr(sound, 'url').replace(/^http:/i, 'https:'), true);
    const title = plainText(tag(item, 'title'));
    const published = Date.parse(plainText(tag(item, 'pubDate')));
    if (!audio || !title || !Number.isFinite(published) || /^video\//i.test(attr(sound, 'type'))) continue;
    const key = hashId(plainText(tag(item, 'guid')) || audio);
    if (seen.has(key)) continue;
    seen.add(key);
    episodes.push({
      key,
      title: shorten(title, 200),
      notes: shorten(extractFeedParagraphs(tag(item, 'description') || tag(item, 'content:encoded') || tag(item, 'itunes:summary')) ?? '', NOTES),
      audio,
      image: picture(item),
      seconds: seconds(plainText(tag(item, 'itunes:duration'))),
      number: whole(tag(item, 'itunes:episode')),
      season: whole(tag(item, 'itunes:season')),
      published: new Date(published).toISOString(),
      website: safeUrl(tag(item, 'link'))
    });
  }
  if (!episodes.length) return null;
  episodes.sort((a, b) => b.published.localeCompare(a.published));

  return {
    title: plainText(tag(head, 'title')),
    description: shorten(plainText(tag(head, 'description') || tag(head, 'itunes:summary')), 700),
    author: plainText(tag(head, 'itunes:author')),
    image: picture(head) ?? safeUrl(tag(tag(head, 'image'), 'url'), true),
    website: safeUrl(tag(head.replace(/<image\b[\s\S]*?<\/image>/i, ''), 'link')),
    language: plainText(tag(head, 'language')).slice(0, 2).toLowerCase() || undefined,
    episodes: episodes.slice(0, max),
    complete: !cut && episodes.length <= max
  };
}

/** The beginning of an answer, where the newest episodes are. Some feeds have ten years of them. */
export async function beginning(res: Response, max: number): Promise<{ text: string; cut: boolean }> {
  const reader = res.body?.getReader();
  if (!reader) return { text: '', cut: false };
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return { text: text + decoder.decode(), cut: false };
    text += decoder.decode(value, { stream: true });
    size += value.byteLength;
    if (size >= max) {
      await reader.cancel().catch(() => undefined);
      return { text, cut: true };
    }
  }
}

const slugOf = (title: string) =>
  title
    .normalize('NFKD')
    // Accents, and the vowel signs of Arabic.
    .replace(/[\u0300-\u036f\u0640\u064b-\u065f\u0670'’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0621-\u064a]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');

/** The address of an episode ends with its key, so that a title that is changed later still leads to it. */
export const episodeSlug = (e: Pick<FeedEpisode, 'key' | 'title'>) => [slugOf(e.title), e.key].filter(Boolean).join('-');
export const keyOf = (slug: string) => slug.slice(slug.lastIndexOf('-') + 1);

const pictureOf = (slug: string, show: FeedShow) => show.image && `/pictures/show/${slug}.jpg`;

export function toPodcast(slug: string, category: string, show: FeedShow): SitePodcast {
  return {
    id: `show-${slug}`,
    slug,
    title: show.title,
    description: show.description,
    creatorId: '',
    authorName: show.author || undefined,
    coverImageUrl: show.image,
    picture: pictureOf(slug, show),
    language: show.language,
    category,
    subscriberCount: 0,
    totalEpisodes: show.complete ? show.episodes.length : 0,
    createdAtUtc: show.episodes[0].published,
    website: show.website,
    outside: true
  };
}

export function toEpisode(slug: string, show: FeedShow, e: FeedEpisode): SiteEpisode {
  return {
    id: `episode-${slug}-${e.key}`,
    podcastId: `show-${slug}`,
    podcastSlug: slug,
    podcastTitle: show.title,
    title: e.title,
    slug: episodeSlug(e),
    description: e.notes || undefined,
    episodeNumber: e.number,
    seasonNumber: e.season,
    durationSeconds: e.seconds,
    playCount: 0,
    audioStreamUrl: e.audio,
    coverImageUrl: e.image,
    picture: e.image && e.image !== show.image ? `/pictures/show/${slug}/${e.key}.jpg` : undefined,
    showPicture: pictureOf(slug, show),
    accessTier: 'Free' as SiteEpisode['accessTier'],
    publishedAtUtc: e.published,
    website: e.website
  };
}
