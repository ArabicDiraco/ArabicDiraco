/**
 * Live suggestions for the header search: coins and stocks with their price, homes, stories
 * (ours and from the news feeds), things to hear, watch and read, meetings and site sections.
 * Every source is optional and time-boxed, so a slow provider never holds up the list.
 */
import type { ArabicDiracoClient, Article } from '@arabicdiraco/sdk';
import { INDEX_FUNDS, STOCK_CATALOG } from '$lib/markets/catalog';
import { assetHref, type CryptoCoin } from '$lib/markets/types';
import { bookAuthor } from '$lib/books';
import { audioArtist, audioHref, episodeCover, episodeHref, episodeShow, showAuthor, showCover, showHref, stationHref } from '$lib/listen';
import { meetingPlace, meetingWhen, isUpcoming, type Meeting } from '$lib/meetings/types';
import { articleHref, articleImage, kicker } from '$lib/news/articleView';
import { getCoins, getTopCoins, searchCoins } from '$lib/server/markets/crypto';
import { getStockQuotes, searchStocks, stocksAvailable } from '$lib/server/markets/stocks';
import { listMeetings } from '$lib/server/meetings/store';
import { listProperties, type HomeNetProperty } from '$lib/server/homenetStore';
import { byDate, getFeedNews } from '$lib/server/news/rss';
import {
  EMPTY_SUGGESTIONS,
  closeness,
  matchScore,
  matches,
  norm,
  type AssetSuggestion,
  type MediaSuggestion,
  type MeetingSuggestion,
  type PageSuggestion,
  type PropertySuggestion,
  type StorySuggestion,
  type Suggestions
} from '$lib/search/types';
import { channelHref, channels, type Channel } from '$lib/tv';

const MAX_ASSETS = 5;

/**
 * Typing sends a request per pause, and the free market-data plans allow only a few
 * calls a minute (Massive: 5). Lookups beyond our own lists get a small budget of their
 * own, so search can never use up the calls the market pages need.
 */
function budget(perMinute: number) {
  let stamps: number[] = [];
  return () => {
    const now = Date.now();
    stamps = stamps.filter((t) => now - t < 60_000);
    if (stamps.length >= perMinute) return false;
    stamps.push(now);
    return true;
  };
}
const coinLookups = budget(8);
const stockLookups = budget(2);

function within<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p.catch(() => fallback), new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);
}

type Scored = AssetSuggestion & { score: number };

function coinSuggestion(c: CryptoCoin, score: number): Scored {
  return {
    kind: 'crypto',
    id: c.id,
    symbol: c.symbol.toUpperCase(),
    name: c.name,
    image: c.image,
    price: c.price,
    changePercent: c.change24h,
    href: assetHref('crypto', c.id),
    score
  };
}

async function cryptoMatches(q: string): Promise<Scored[]> {
  const top = await getTopCoins().catch(() => [] as CryptoCoin[]);
  const local = top
    .map((c) => coinSuggestion(c, matchScore(q, c.symbol, c.name) + (c.rank ? Math.max(0, 5 - c.rank / 10) : 0)))
    .filter((c) => c.score > 5);
  // look further than the top 50 only for real words, and only when the top list has no strong hit
  if (norm(q).length < 2 || local.some((c) => c.score >= 80)) return local;
  const hits = await searchCoins(q, coinLookups).catch(() => []);
  // Thousands of coins are named after something people look for; only the ones that are traded for real money count.
  const extra = hits.filter((h) => h.rank && h.rank <= 1000 && !local.some((c) => c.id === h.id)).slice(0, 3);
  if (!extra.length) return local;
  const priced = await getCoins(extra.map((h) => h.id)).catch(() => [] as CryptoCoin[]);
  const more = extra.map((h) => {
    const c = priced.find((p) => p.id === h.id);
    // coins beyond the top 50 rank below known names that match as well
    const score = (matchScore(q, h.symbol, h.name) || 30) - 10;
    return c
      ? coinSuggestion({ ...c, image: c.image ?? h.image ?? null }, score)
      : { kind: 'crypto' as const, id: h.id, symbol: h.symbol, name: h.name, image: h.image ?? null, price: null, changePercent: null, href: assetHref('crypto', h.id), score };
  });
  return [...local, ...more];
}

async function stockMatches(q: string): Promise<Scored[]> {
  let found = [...STOCK_CATALOG, ...INDEX_FUNDS]
    .map((s) => ({ symbol: s.symbol, name: s.name, score: matchScore(q, s.symbol, s.name) }))
    .filter((s) => s.score > 0)
    // the companies the market pages follow are the ones people look for most
    .map((s) => ({ ...s, score: s.score + 8 }));
  if (!found.length && norm(q).length >= 2 && stocksAvailable()) {
    const hits = await searchStocks(q, stockLookups).catch(() => []);
    found = hits.slice(0, 3).map((h) => ({ symbol: h.symbol, name: h.name, score: matchScore(q, h.symbol, h.name) || 30 }));
  }
  if (!found.length) return [];
  const quotes = stocksAvailable() ? await getStockQuotes(found.map((s) => s.symbol)).catch(() => []) : [];
  return found.map((s) => {
    const quote = quotes.find((x) => x.symbol === s.symbol);
    return {
      kind: 'stock' as const,
      id: s.symbol,
      symbol: s.symbol,
      name: s.name,
      image: null,
      price: quote?.price ?? null,
      changePercent: quote?.changePercent ?? null,
      href: assetHref('stock', s.symbol),
      score: s.score
    };
  });
}

/** Coins and stocks matching the query, best first. */
export async function assetSuggestions(q: string, max = MAX_ASSETS, waitMs = 2500): Promise<AssetSuggestion[]> {
  const [coins, stocks] = await Promise.all([within(cryptoMatches(q), waitMs, []), within(stockMatches(q), waitMs, [])]);
  const all = [...coins, ...stocks].sort((a, b) => b.score - a.score);
  const best = all[0]?.score ?? 0;
  return all
    .filter((a) => a.score >= best - 45)
    .slice(0, max)
    .map(({ score: _score, ...rest }) => rest);
}

function story(a: Article): StorySuggestion {
  return {
    title: a.title,
    href: articleHref(a),
    source: kicker(a),
    date: a.publishedAtUtc,
    image: articleImage(a) ?? null
  };
}

async function storySuggestions(q: string, client: ArabicDiracoClient | undefined): Promise<StorySuggestion[]> {
  const [own, feed] = await Promise.all([
    client ? within(client.getNews({ query: q, page: 1, pageSize: 3 }).then((r) => r.items ?? []), 1500, [] as Article[]) : [],
    within(getFeedNews({ query: q }), 1500, [] as Article[])
  ]);
  return [...own.slice(0, 2), ...feed]
    .sort(byDate)
    .slice(0, 4)
    .map(story);
}

const ANY_HOME = /^(homenet|homes?|house|houses|real estate|property|properties|vastgoed|huis|huizen|بيت|بيوت|عقار|عقارات)$/;

/** Homes with all the words somewhere in what is known about them. */
export async function findHomes(q: string): Promise<HomeNetProperty[]> {
  const all = await listProperties({ status: 'active' });
  if (ANY_HOME.test(norm(q))) return all;
  return all.filter((p) =>
    matches(
      q,
      `${p.title} ${p.city} ${p.neighborhood} ${p.address} ${p.category} ${p.purpose === 'rent' ? 'rent for rent huur' : 'buy sale for sale koop'} ${p.description} ${p.amenities.join(' ')} ${p.agent?.name ?? ''}`
    )
  );
}

async function propertySuggestions(q: string): Promise<PropertySuggestion[]> {
  return (await within(findHomes(q), 1000, [])).slice(0, 4).map((p) => ({
    id: p.id,
    title: p.title,
    href: `/homenet/${p.slug}`,
    purpose: p.purpose,
    category: p.category,
    city: p.city,
    neighborhood: p.neighborhood,
    price: p.price,
    currency: p.currency,
    pricePeriod: p.pricePeriod,
    bedrooms: p.bedrooms,
    bathrooms: p.bathrooms,
    image: p.images[0] ?? null
  }));
}

/** Meetings with the words in their name or place; those still to come first. */
export async function findMeetings(q: string): Promise<Meeting[]> {
  return (await listMeetings())
    .filter((m) => matches(q, `${m.name} ${m.city ?? ''} ${m.venue ?? ''} ${m.organizer ?? ''}`))
    .sort((a, b) => Number(isUpcoming(b)) - Number(isUpcoming(a)));
}

async function meetingSuggestions(q: string): Promise<MeetingSuggestion[]> {
  return (await within(findMeetings(q), 1000, [])).slice(0, 2).map((m) => {
    const w = meetingWhen(m);
    return { name: m.name, href: `/meetings/${m.slug}`, date: `${w.date.replace(/, \d{4}$/, '')} · ${w.time.split(' – ')[0]}`, place: meetingPlace(m) };
  });
}

export const findChannels = (q: string): Channel[] => channels.filter((c) => matches(q, `${c.name} ${c.also ?? ''} ${c.about} ${c.language} tv television تلفزيون`));

/** Books, shows, stations and channels that are called what someone types, or were made by them. */
async function mediaSuggestions(q: string, client: ArabicDiracoClient | undefined): Promise<MediaSuggestion[]> {
  const found = client && (await within(client.search(q), 1500, null));
  const all: MediaSuggestion[] = [
    ...(found?.radio ?? []).map((s) => ({ kind: 'Radio' as const, title: s.name, by: s.genre ?? '', href: stationHref(s), image: s.logoUrl })),
    ...(found?.podcasts ?? []).map((p) => ({ kind: 'Podcast' as const, title: p.title, by: showAuthor(p), href: showHref(p), image: showCover(p) })),
    ...(found?.books ?? []).map((b) => ({ kind: 'Book' as const, title: b.title, by: bookAuthor(b), href: `/books/${b.slug || b.id}`, image: b.coverImageUrl })),
    ...(found?.audio ?? []).map((a) => ({ kind: 'Recording' as const, title: a.title, by: audioArtist(a), href: audioHref(a), image: a.coverImageUrl })),
    ...findChannels(q).map((c) => ({ kind: 'TV' as const, title: c.name, by: c.language, href: channelHref(c) })),
    ...(found?.episodes ?? []).map((e) => ({ kind: 'Episode' as const, title: e.title, by: e.podcastTitle ?? '', href: episodeHref(e, episodeShow(e)), image: episodeCover(e, episodeShow(e)) }))
  ];
  let episodes = 0;
  return all
    .map((m) => {
      const close = closeness(q, m.title, m.kind === 'Episode' ? '' : m.by);
      // A station or channel is also found by its country, its language or its name in Arabic; one episode matters less than a whole show.
      return { m, close: m.kind === 'Episode' ? close - 2 : close || (m.kind === 'Radio' || m.kind === 'TV' ? 1 : 0) };
    })
    .filter(({ close }) => close > 0)
    .sort((a, b) => b.close - a.close)
    .filter(({ m }) => m.kind !== 'Episode' || ++episodes <= 2)
    .slice(0, 5)
    .map(({ m }) => m);
}

const PAGES: (PageSuggestion & { words: string })[] = [
  { label: 'HomeNet', hint: 'Homes to buy or rent in Dubai', href: '/homenet', words: 'homenet real estate property properties homes villas apartments offices rent buy vastgoed huizen بيوت عقارات شقق ايجار' },
  { label: 'Online Banking', hint: 'Diraco Pay, not open yet', href: '/Banking', words: 'banking online banking diraco pay invoice payments account bank betalen بنك دفع' },
  { label: 'Make your card', hint: 'Your own card in 3D', href: '/Banking/card', words: 'card cards make design own 3d bank credit debit kaart kaartje pas ontwerp maken carte بطاقة تصميم' },
  { label: 'Markets', hint: 'Stock and crypto prices', href: '/markets', words: 'markets stocks shares crypto prices beurs bourse اسواق اسهم' },
  { label: 'Invest', hint: 'Practise with money that doesn’t exist', href: '/invest', words: 'invest investing practice trading orders stop loss beleggen استثمار تداول' },
  { label: 'Crypto', hint: 'The biggest coins', href: '/markets/crypto', words: 'crypto coins bitcoin ethereum عملات رقمية' },
  { label: 'Stocks', hint: 'Companies and index funds', href: '/markets/stocks', words: 'stocks shares companies aandelen actions اسهم شركات' },
  { label: 'Currencies and gold', hint: 'What the dirham is worth, gold per gram', href: '/markets/currencies', words: 'currencies currency exchange rate dirham dollar euro rupee pound riyal gold silver koers goud valuta devises or عملات درهم ذهب فضة دولار' },
  { label: 'Watchlist', hint: 'The stocks and coins you follow', href: '/markets/watchlist', words: 'watchlist favorites following' },
  { label: 'News', hint: 'Latest stories', href: '/news', words: 'news nieuws nouvelles stories articles اخبار' },
  { label: 'Meetings', hint: 'Talks and events in and around Dubai', href: '/meetings', words: 'meetings events meetups luma agenda لقاءات فعاليات' },
  { label: 'Radio', hint: 'Live stations', href: '/radio', words: 'radio live stations fm راديو اذاعة' },
  { label: 'Podcasts', hint: 'Shows and episodes', href: '/podcasts', words: 'podcasts episodes shows بودكاست' },
  { label: 'Audiobooks and music', hint: 'Books read aloud, and recordings', href: '/audio', words: 'audio audiobooks music recordings luisterboeken muziek صوتيات موسيقى' },
  { label: 'TV', hint: 'News channels that broadcast live', href: '/tv', words: 'tv video television live تلفزيون قنوات' },
  { label: 'Books', hint: 'Classics to read here for free', href: '/books', words: 'books boeken livres reading كتب' },
  { label: 'Discover', hint: 'Something for today from every section', href: '/discover', words: 'discover today ontdek اكتشف' },
  { label: 'All sections', hint: 'Everything on one page', href: '/overview', words: 'sections overview all menu overzicht' },
  { label: 'Help', hint: 'Answers, and a way to write to us', href: '/support', words: 'help support contact question problem hulp aide klantenservice مساعدة' },
  { label: 'Your profile', hint: 'Your name, picture and what you saved', href: '/profile', words: 'profile account me my name picture photo avatar profiel naam foto profil حساب ملف' },
  { label: 'Settings', hint: 'What this browser keeps', href: '/settings', words: 'settings instellingen delete preferences اعدادات' },
  { label: 'Saved', hint: 'Stories and shows you kept', href: '/saved', words: 'saved bewaard favorites library' },
  { label: 'Mortgage calculator', hint: 'What a home in Dubai costs a month', href: '/homenet/mortgage', words: 'mortgage calculator loan hypotheek credit' },
  { label: 'What homes sold for', hint: 'Prices and rents by area in Dubai', href: '/homenet/market', words: 'dubai property prices rents areas yield huizenprijzen' },
  { label: 'iPhone app', hint: 'What the app does', href: '/app', words: 'app iphone ios download تطبيق' },
  { label: 'Stickers', hint: 'Drawings to send to friends', href: '/stickers', words: 'stickers ملصقات' },
  { label: 'About', hint: 'The company behind this website', href: '/about', words: 'about company diraco over' },
  { label: 'Privacy', hint: 'What we keep about you', href: '/privacy', words: 'privacy data cookies خصوصية' },
  { label: 'Messages', hint: 'Your chats', href: '/messages', words: 'messages chat inbox رسائل' }
];

/** Parts of the website that are about the words. */
export function findPages(q: string, max = 3): PageSuggestion[] {
  const words = norm(q).split(' ').filter((w) => w.length > 1);
  if (!words.length) return [];
  return PAGES.filter((p) => {
    const about = norm(p.words).split(' ');
    return words.every((w) => about.some((x) => x.startsWith(w)));
  })
    .slice(0, max)
    .map(({ words: _w, ...p }) => p);
}

export async function getSuggestions(query: string, client?: ArabicDiracoClient): Promise<Suggestions> {
  const q = query.trim().slice(0, 60);
  if (!norm(q)) return { ...EMPTY_SUGGESTIONS, q };
  const [assets, properties, stories, media, meetings] = await Promise.all([
    assetSuggestions(q),
    propertySuggestions(q),
    storySuggestions(q, client),
    mediaSuggestions(q, client),
    meetingSuggestions(q)
  ]);
  return { q, assets, properties, stories, media, meetings, pages: findPages(q) };
}
