import type { RequestHandler } from './$types';
import type { Article } from '@arabicdiraco/sdk';
import { audioHref, showHref, stationHref, type SitePodcast, type SiteStation } from '$lib/listen';
import { assetHref } from '$lib/markets/types';
import { isUpcoming } from '$lib/meetings/types';
import { articleHref, categoryHref, newsCategories } from '$lib/news/articleView';
import { listProperties } from '$lib/server/homenetStore';
import { recordings } from '$lib/server/listen/recordings';
import { getTopCoins } from '$lib/server/markets/crypto';
import { listMeetings } from '$lib/server/meetings/store';
import { siteOrigin } from '$lib/server/siteOrigin';
import { channelHref, channels } from '$lib/tv';

interface Entry {
  path: string;
  /** How often it changes, and how much it matters among our own pages. */
  every: 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  weight: number;
  changed?: string;
}

const PAGES: [path: string, weight: number, every: Entry['every']][] = [
  ['', 1, 'hourly'],
  ['/news', 0.9, 'hourly'],
  ['/markets', 0.9, 'hourly'],
  ['/markets/crypto', 0.8, 'hourly'],
  ['/markets/currencies', 0.8, 'hourly'],
  ['/homenet', 0.9, 'daily'],
  ['/homenet/market', 0.8, 'weekly'],
  ['/homenet/mortgage', 0.8, 'monthly'],
  ['/homenet/agents', 0.8, 'monthly'],
  ['/homenet/submit', 0.6, 'monthly'],
  ['/invest', 0.7, 'hourly'],
  ['/podcasts', 0.8, 'daily'],
  ['/radio', 0.8, 'weekly'],
  ['/tv', 0.8, 'weekly'],
  ['/books', 0.8, 'weekly'],
  ['/audio', 0.8, 'weekly'],
  ['/meetings', 0.8, 'daily'],
  ['/discover', 0.7, 'daily'],
  ['/overview', 0.7, 'monthly'],
  ['/creators', 0.6, 'weekly'],
  ['/support', 0.7, 'monthly'],
  ['/Banking', 0.6, 'monthly'],
  ['/Banking/card', 0.6, 'monthly'],
  ['/app', 0.6, 'monthly'],
  ['/about', 0.5, 'monthly'],
  ['/contact', 0.5, 'monthly'],
  ['/stickers', 0.4, 'monthly'],
  ['/privacy', 0.3, 'yearly']
];

const day = (raw: string | undefined) => {
  const t = Date.parse(raw ?? '');
  return Number.isFinite(t) ? new Date(t).toISOString() : undefined;
};

export const GET: RequestHandler = async ({ locals, url }) => {
  const origin = siteOrigin(url);
  const client = locals.arabicdiraco;
  const [stories, homes, shows, books, stations, meetings, coins] = await Promise.all([
    client.getNews({ pageSize: 100 }).then((r) => r.items ?? []).catch(() => [] as Article[]),
    listProperties({ status: 'active' }).catch(() => []),
    client.getPodcasts({ pageSize: 100 }).then((r) => r.items as SitePodcast[]).catch(() => []),
    client.getBooks({ pageSize: 200 }).then((r) => r.items).catch(() => []),
    client.getRadioStations().then((all) => all as SiteStation[]).catch(() => []),
    listMeetings().catch(() => []),
    getTopCoins().catch(() => [])
  ]);

  const entries: Entry[] = [
    ...PAGES.map(([path, weight, every]) => ({ path, weight, every })),
    ...newsCategories.filter((c) => c.slug).map((c) => ({ path: categoryHref(c.slug), weight: 0.7, every: 'hourly' as const })),
    ...homes.map((p) => ({ path: `/homenet/${p.slug}`, weight: 0.8, every: 'daily' as const, changed: day(p.updatedAt || p.createdAt) })),
    // Stories of other publishers are theirs to list; only our own are here.
    ...stories.map((a) => ({ path: articleHref(a), weight: 0.8, every: 'daily' as const, changed: day(a.updatedAtUtc || a.publishedAtUtc) })),
    ...shows.map((p) => ({ path: showHref(p), weight: 0.7, every: 'daily' as const })),
    ...books.map((b) => ({ path: `/books/${b.slug || b.id}`, weight: 0.7, every: 'monthly' as const })),
    ...recordings.map((r) => ({ path: audioHref(r), weight: 0.7, every: 'monthly' as const })),
    ...stations.map((s) => ({ path: stationHref(s), weight: 0.6, every: 'monthly' as const })),
    ...channels.map((c) => ({ path: channelHref(c), weight: 0.6, every: 'daily' as const })),
    ...meetings.filter((m) => isUpcoming(m)).map((m) => ({ path: `/meetings/${m.slug}`, weight: 0.6, every: 'daily' as const, changed: day(m.updatedAt) })),
    ...coins.map((c) => ({ path: assetHref('crypto', c.id), weight: 0.5, every: 'hourly' as const }))
  ];

  const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.map(
      (e) =>
        `  <url><loc>${escape(new URL(e.path || '/', origin).href)}</loc>${e.changed ? `<lastmod>${e.changed}</lastmod>` : ''}<changefreq>${e.every}</changefreq><priority>${e.weight.toFixed(1)}</priority></url>`
    ),
    '</urlset>'
  ].join('\n');

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=14400'
    }
  });
};
