import type { Article } from '@arabicdiraco/sdk';
import type { SiteAudio, SiteEpisode, SitePodcast, SiteStation } from '$lib/listen';
import { audioArtist, showAuthor } from '$lib/listen';
import { bookAuthor, type SiteBook } from '$lib/books';
import { closeness, norm } from '$lib/search/types';
import { byDate, getFeedNews } from '$lib/server/news/rss';
import { assetSuggestions, findChannels, findHomes, findMeetings, findPages } from '$lib/server/search/suggest';
import type { PageServerLoad } from './$types';

/** On the page with everything: how many of each kind. With one kind: at most this many. */
const FEW = 6;
const MANY = 60;

/** The best first: what is called that, then what has the words elsewhere. */
function nearest<T>(query: string, items: T[], title: (item: T) => string, by: (item: T) => string = () => ''): T[] {
  return items
    .map((item) => ({ item, close: closeness(query, title(item), by(item)) }))
    .sort((a, b) => b.close - a.close)
    .map(({ item }) => item);
}

export const load: PageServerLoad = async ({ locals, url }) => {
  const query = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
  if (!norm(query)) return { query: '', kinds: [], kind: null, groups: [], pages: [] };

  const [found, assets, homes, feed, meetings] = await Promise.all([
    locals.arabicdiraco.search(query).catch(() => null),
    assetSuggestions(query, 12, 4000),
    findHomes(query).catch(() => []),
    getFeedNews({ query }).catch(() => []),
    findMeetings(query).catch(() => [])
  ]);
  const stories: Article[] = [...(found?.articles ?? []), ...feed].sort(byDate);

  const all = [
    { kind: 'Market' as const, name: 'Markets', items: assets, best: assets.some((a) => norm(a.symbol) === norm(query)) ? 5 : closeness(query, assets[0]?.name ?? '') },
    group('Article', 'News', stories, (a) => a.title),
    group('HomeNet', 'Homes', homes, (h) => h.title),
    group('Podcast', 'Podcasts', nearest(query, (found?.podcasts ?? []) as SitePodcast[], (p) => p.title, showAuthor), (p) => p.title),
    group('PodcastEpisode', 'Episodes', nearest(query, (found?.episodes ?? []) as SiteEpisode[], (e) => e.title), (e) => e.title),
    group('Radio', 'Radio', nearest(query, (found?.radio ?? []) as SiteStation[], (s) => s.name), (s) => s.name),
    group('TV', 'TV', nearest(query, findChannels(query), (c) => c.name), (c) => c.name),
    group('Audio', 'Audiobooks and music', nearest(query, (found?.audio ?? []) as SiteAudio[], (t) => t.title, audioArtist), (t) => t.title),
    group('Book', 'Books', nearest(query, (found?.books ?? []) as SiteBook[], (b) => b.title, bookAuthor), (b) => b.title),
    group('Meeting', 'Meetings', meetings, (m) => m.name),
    group('Creator', 'People', nearest(query, found?.creators ?? [], (c) => c.displayName), (c) => c.displayName)
  ].filter((g) => g.items.length);

  function group<K extends string, T>(kind: K, name: string, items: T[], title: (item: T) => string) {
    return { kind, name, items, best: items.length ? closeness(query, title(items[0])) : 0 };
  }

  const type = url.searchParams.get('type');
  const chosen = all.find((g) => g.kind === type);
  return {
    query,
    /** Only what there is something of. */
    kinds: all.map((g) => ({ kind: g.kind, name: g.name, count: g.items.length })),
    kind: chosen?.kind ?? null,
    // What is called that comes before what only mentions it.
    groups: (chosen ? [chosen] : all.sort((a, b) => b.best - a.best)).map(({ best: _best, ...g }) => ({
      ...g,
      count: g.items.length,
      items: g.items.slice(0, chosen ? MANY : FEW)
    })) as Groups,
    pages: chosen ? [] : findPages(query, 6)
  };

  // One type for each kind, so that the page knows what is in it.
  type Limited<G> = G extends { kind: infer K; name: string; items: (infer T)[] } ? { kind: K; name: string; items: T[]; count: number } : never;
  type Groups = Limited<(typeof all)[number]>[];
};
