import { audioHref, showAuthor, showHref, stationHref, type SitePodcast, type SiteStation } from '$lib/listen';
import { channelHref, channels } from '$lib/tv';
import type { SiteContent } from './content';
import { SOURCES } from './dubaiMarket';
import { recordings } from './listen/recordings';
import { ARABIC_SOURCES, FEED_SOURCES } from './news/rss';
import { stocksAvailable } from './markets/stocks';

/** Someone whose work is on this website: what it is, where it is here, and their own website. */
export interface Maker {
  name: string;
  note?: string;
  href?: string;
  website?: string;
}

export interface MakerGroup {
  title: string;
  text: string;
  makers: Maker[];
}

const once = <T>(list: T[], key: (item: T) => string) => [...new Map(list.map((item) => [key(item), item])).values()];
const byName = (a: Maker, b: Maker) => a.name.localeCompare(b.name, 'en');

/** Everyone whose news, programmes, books and figures are here, from the same lists the pages use. */
export async function makers(client: SiteContent): Promise<MakerGroup[]> {
  const [shows, stations] = await Promise.all([
    client.getPodcasts({ page: 1, pageSize: 200 }).then((r) => r.items as SitePodcast[]).catch(() => []),
    client.getRadioStations().then((all) => all as SiteStation[]).catch(() => [])
  ]);
  const bach = recordings.find((r) => r.slug === 'goldberg-variations');

  return [
    {
      title: 'News',
      text: 'We show the beginning of their stories. The whole story is on their own website.',
      makers: [
        ...once(FEED_SOURCES, (s) => s.name).map((s) => ({ name: s.name, website: s.site })).sort(byName),
        ...once(ARABIC_SOURCES, (s) => s.name).filter((s) => !FEED_SOURCES.some((e) => e.name === s.name)).map((s) => ({ name: s.name, website: s.site }))
      ]
    },
    {
      title: 'Podcasts',
      text: 'They publish their shows for every podcast app. The sound comes straight from them.',
      makers: shows.map((p) => ({ name: p.title, note: showAuthor(p) === p.title ? undefined : showAuthor(p), href: showHref(p), website: p.website })).sort(byName)
    },
    {
      title: 'Radio',
      text: 'Stations that send their programme over the internet for everyone.',
      makers: [
        ...stations.map((s) => ({ name: s.name, note: s.country, href: stationHref(s), website: s.website })).sort(byName),
        { name: 'Radio Browser', note: 'Volunteers who check which stations are on air', website: 'https://www.radio-browser.info' }
      ]
    },
    {
      title: 'TV',
      text: 'Channels that broadcast on YouTube all day.',
      makers: channels.map((c) => ({ name: c.name, note: `In ${c.language}`, href: channelHref(c), website: `https://www.youtube.com/channel/${c.youtube}` })).sort(byName)
    },
    {
      title: 'Books and recordings',
      text: 'The copyright of these books has ended. Volunteers made the texts ready, and read them aloud.',
      makers: [
        { name: 'Standard Ebooks', note: 'Carefully made texts of classic books', href: '/books', website: 'https://standardebooks.org' },
        { name: 'Project Gutenberg', note: 'The oldest library on the internet', href: '/books', website: 'https://www.gutenberg.org' },
        { name: 'LibriVox', note: 'Volunteers who read books aloud', href: '/audio', website: 'https://librivox.org' },
        ...(bach ? [{ name: 'Kimiko Ishizaka', note: 'Plays Bach on the piano', href: audioHref(bach), website: bach.website }] : []),
        { name: 'Musopen', note: 'Music that belongs to everyone', href: '/audio/chopin-nocturnes', website: 'https://musopen.org' },
        { name: 'Internet Archive', note: 'Keeps all these recordings', website: 'https://archive.org' }
      ]
    },
    {
      title: 'Prices and figures',
      text: 'Where the numbers come from.',
      makers: [
        { name: 'CoinGecko', note: 'Coins, currencies, gold and silver', href: '/markets', website: 'https://www.coingecko.com' },
        ...(stocksAvailable() ? [{ name: 'Massive', note: 'Stocks', href: '/markets/stocks', website: 'https://massive.com' }] : []),
        { name: 'Taza', note: 'What homes in Dubai sold for, from the open records of the Dubai Land Department', href: '/homenet/market', website: SOURCES.publisher },
        { name: 'Dubai Data and Statistics Establishment', note: 'The price index of homes', href: '/homenet/market', website: SOURCES.records },
        { name: 'Logo.dev', note: 'Logos of companies', website: 'https://www.logo.dev' }
      ]
    },
    {
      title: 'Meetings',
      text: 'Everyone can put an event on Luma. We show the ones in and around Dubai.',
      makers: [{ name: 'Luma', note: 'Talks and events', href: '/meetings', website: 'https://luma.com/dubai' }]
    }
  ].filter((g) => g.makers.length);
}
