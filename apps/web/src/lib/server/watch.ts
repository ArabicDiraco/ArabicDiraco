import { cachedForAll } from '$lib/server/markets/cache';
import { attr, plainText, tag } from '$lib/server/news/rss';
import { afterResponse } from '$lib/server/shared';
import type { Channel, Video } from '$lib/tv';

/** YouTube publishes the fifteen newest videos of a channel in a feed. */
const FRESH = 15 * 60_000;
const KEEP = 2 * 24 * 3_600_000;
const PAUSE = 5 * 60_000;

const resting = new Map<string, number>();

/** Without the short upright ones, which are made for a phone held in one hand. */
export function parseVideos(xml: string): Video[] {
  return (xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? []).flatMap((entry) => {
    const id = plainText(tag(entry, 'yt:videoId'));
    const title = plainText(tag(entry, 'title'));
    const published = Date.parse(plainText(tag(entry, 'published')));
    const link = attr(entry.match(/<link\b[^>]*>/i)?.[0] ?? '', 'href');
    if (!isVideoId(id) || !title || !Number.isFinite(published) || link.includes('/shorts/')) return [];
    return [{ id, title, published: new Date(published).toISOString() }];
  });
}

export const isVideoId = (id: string) => /^[\w-]{11}$/.test(id);

/** YouTube often says "not now" and answers a moment later. */
async function load(channel: Channel): Promise<Video[]> {
  // The first one is YouTube's own list of a channel's long videos, the second has everything.
  const long = `playlist_id=UULF${channel.youtube.slice(2)}`;
  let problem: unknown;
  for (const which of [long, long, `channel_id=${channel.youtube}`, long]) {
    try {
      const res = await fetch(`https://www.youtube.com/feeds/videos.xml?${which}`, {
        headers: { accept: 'application/atom+xml, application/xml;q=0.9, text/xml;q=0.8' },
        signal: AbortSignal.timeout(3_000)
      });
      if (!res.ok) throw new Error(`feed ${res.status}`);
      return parseVideos(await res.text());
    } catch (err) {
      problem = err;
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw problem;
}

async function videosOf(channel: Channel): Promise<Video[]> {
  if ((resting.get(channel.slug) ?? 0) > Date.now()) return [];
  try {
    return await cachedForAll(`videos:${channel.youtube}`, FRESH, () => load(channel), KEEP);
  } catch (err) {
    resting.set(channel.slug, Date.now() + PAUSE);
    console.warn(`[tv] The videos of ${channel.name} could not be read (${(err as Error).message})`);
    return [];
  }
}

/** The page doesn't wait long for them; the next visitor has them. */
export async function newestVideos(channel: Channel, waitMs = 3_500): Promise<Video[]> {
  const loading = videosOf(channel);
  afterResponse(loading);
  return Promise.race([loading, new Promise<Video[]>((resolve) => setTimeout(resolve, waitMs, []))]);
}
