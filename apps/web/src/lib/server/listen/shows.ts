import type { SiteEpisode, SitePodcast } from '$lib/listen';
import { matches, norm } from '$lib/search/types';
import { cachedForAll } from '$lib/server/markets/cache';
import { afterResponse } from '$lib/server/shared';
import list from './shows.json';
import { beginning, keyOf, parseShow, toEpisode, toPodcast, type FeedShow } from './feed';

/**
 * Podcasts of others that everyone may play: each maker publishes a feed for podcast apps. `shows.json` has the shows we
 * chose; what they are called and their episodes always come from the feed itself.
 */
interface Listed {
  slug: string;
  feed: string;
  category: string;
  /** Only when the one in the feed is wrong. */
  website?: string;
}

const listed = list as Listed[];
const FRESH = 30 * 60_000;
const KEEP = 3 * 24 * 3_600_000;
const MAX_BYTES = 1_500_000;
const EPISODES = 60;
const PAUSE = 5 * 60_000;

/** Feeds that didn't work, and until when we leave them alone. */
const resting = new Map<string, number>();

async function load(entry: Listed): Promise<FeedShow> {
  const res = await fetch(entry.feed, {
    headers: { accept: 'application/rss+xml, application/xml;q=0.9, text/xml;q=0.8', 'user-agent': 'Mozilla/5.0 (compatible; PodcastReader/1.0)' },
    signal: AbortSignal.timeout(8_000)
  });
  if (!res.ok) throw new Error(`feed ${res.status}`);
  const { text, cut } = await beginning(res, MAX_BYTES);
  const show = parseShow(text, EPISODES, cut);
  if (!show?.title) throw new Error('no episodes');
  return entry.website ? { ...show, website: entry.website } : show;
}

async function showOf(entry: Listed): Promise<FeedShow | null> {
  if ((resting.get(entry.slug) ?? 0) > Date.now()) return null;
  try {
    return await cachedForAll(`show:${entry.feed}`, FRESH, () => load(entry), KEEP);
  } catch (err) {
    resting.set(entry.slug, Date.now() + PAUSE);
    console.warn(`[podcasts] ${entry.slug} could not be read (${(err as Error).message})`);
    return null;
  }
}

const after = (ms: number) => new Promise<null>((resolve) => setTimeout(resolve, ms, null));

type Found = { entry: Listed; show: FeedShow };

/** Every show that answers in time, in the order of our list. The page doesn't wait for a slow one; the next visitor has it. */
async function all(waitMs = 4_000): Promise<Found[]> {
  const found = await Promise.all(
    listed.map(async (entry) => {
      const loading = showOf(entry);
      afterResponse(loading);
      const show = await Promise.race([loading, after(waitMs)]);
      return show && { entry, show };
    })
  );
  return found.filter((f): f is Found => !!f);
}

export async function findShows({ category, query = '' }: { category?: string; query?: string } = {}): Promise<SitePodcast[]> {
  return (await all())
    .filter(({ entry, show }) => (!category || entry.category === category) && matches(query, `${show.title} ${show.author} ${show.description} ${entry.category}`))
    .map(({ entry, show }) => toPodcast(entry.slug, entry.category, show));
}

const entryOf = (idOrSlug: string) => listed.find((s) => s.slug === idOrSlug || `show-${s.slug}` === idOrSlug);

export async function showBySlug(idOrSlug: string): Promise<SitePodcast | undefined> {
  const entry = entryOf(idOrSlug);
  const show = entry && (await showOf(entry));
  return show ? toPodcast(entry.slug, entry.category, show) : undefined;
}

/** Undefined when the show isn't one of these. */
export async function episodesOf(idOrSlug: string): Promise<SiteEpisode[] | undefined> {
  const entry = entryOf(idOrSlug);
  if (!entry) return undefined;
  const show = await showOf(entry);
  return show?.episodes.map((e) => toEpisode(entry.slug, show, e)) ?? [];
}

export async function findEpisode(show: string, slug: string): Promise<SiteEpisode | undefined> {
  const key = keyOf(slug);
  return (await episodesOf(show))?.find((e) => keyOf(e.slug) === key);
}

/** Where the maker keeps the cover, or the picture of the episode with this key. */
export async function coverAddress(slug: string, episode?: string): Promise<string | undefined> {
  const entry = listed.find((s) => s.slug === slug);
  const show = entry && (await showOf(entry));
  return (episode && show?.episodes.find((e) => e.key === episode)?.image) || show?.image;
}

/** The newest episodes of all shows together, at most one or a few of each. */
export async function newestEpisodes(max: number, perShow = 1): Promise<{ episode: SiteEpisode; show: SitePodcast }[]> {
  return (await all())
    .flatMap(({ entry, show }) =>
      show.episodes.slice(0, perShow).map((e) => ({ episode: toEpisode(entry.slug, show, e), show: toPodcast(entry.slug, entry.category, show) }))
    )
    .sort((a, b) => b.episode.publishedAtUtc.localeCompare(a.episode.publishedAtUtc))
    .slice(0, max);
}

export async function searchEpisodes(query: string, max = 48): Promise<SiteEpisode[]> {
  if (!norm(query)) return [];
  return (await all())
    .flatMap(({ entry, show }) => show.episodes.filter((e) => matches(query, `${e.title} ${show.title}`)).map((e) => toEpisode(entry.slug, show, e)))
    .sort((a, b) => b.publishedAtUtc.localeCompare(a.publishedAtUtc))
    .slice(0, max);
}
