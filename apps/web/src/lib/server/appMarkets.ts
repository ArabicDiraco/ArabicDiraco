/** Market shapes for the iPhone app. Same rule as `appFeed.ts`: add fields, never rename or remove one. */
import { formatChange, formatCompact, formatPercent, formatPrice, seriesChange, tradingDay } from '$lib/markets/format';
import { logoUrl } from '$lib/markets/logos';
import type { AssetRow, CryptoCoin, PricePoint, StockProfile, StockQuote } from '$lib/markets/types';
import { coinRow, stockRow } from './markets/rows';

export const nobody = new Set<string>();

export function appAsset(r: AssetRow, name = r.name) {
  return {
    id: `${r.kind}:${r.id}`,
    kind: r.kind,
    symbol: r.id,
    ticker: r.ticker,
    name,
    image: r.image || logoUrl(r.kind, r.ticker, 60),
    price: r.price,
    change: r.changePercent,
    spark: r.sparkline ?? [],
    sector: r.sector ?? null,
    path: r.href
  };
}

/** At most `max` points, always with the first and last one: a phone chart shows no more. */
export function thin(points: PricePoint[], max = 180): PricePoint[] {
  if (points.length <= max) return points;
  const step = (points.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => points[Math.round(i * step)]);
}

/** What to look for in the news: "The Coca-Cola Company" is "Coca-Cola" in a headline. */
export function newsQuery(name: string): string {
  return name
    .replace(/^the /i, '')
    .replace(/[,.]? (inc|incorporated|corp|corporation|company|co|ltd|limited|plc|n\.?v|platforms|class [a-c]|common stock)\b\.?.*$/i, '')
    .replace(/ &$/, '')
    .trim();
}

const figure = (label: string, value: string) => ({ label, value });
const known = (list: { label: string; value: string }[]) => list.filter((f) => f.value && f.value !== '—');

function chartOf(range: string, ranges: readonly string[], points: PricePoint[]) {
  return { ranges, range, points: thin(points), rangeChange: seriesChange(points) };
}

export function appStockPage(symbol: string, name: string, q: StockQuote | null, p: StockProfile | null, range: string, ranges: readonly string[], points: PricePoint[]) {
  const row: AssetRow = q
    ? { ...stockRow(q, nobody), name }
    : { kind: 'stock', id: symbol, ticker: symbol, name, image: null, price: null, changePercent: null, href: `/markets/stocks/${encodeURIComponent(symbol)}`, watched: false };
  return {
    asset: appAsset(row),
    line: [symbol, p?.exchange?.replace(/^X/, '')].filter(Boolean).join(' · '),
    changeText: q ? `${formatChange(q.change)} (${formatPercent(q.changePercent)})` : null,
    note: q ? `Close of ${tradingDay(q.asOf)} · US dollars` : 'No recent price for this stock.',
    chart: chartOf(range, ranges, points),
    figures: known([
      figure('Open', formatPrice(q?.open)),
      figure('Previous close', formatPrice(q?.previousClose)),
      figure('Day high', formatPrice(q?.high)),
      figure('Day low', formatPrice(q?.low)),
      figure('Volume', formatCompact(q?.volume, false)),
      figure('Market cap', formatCompact(p?.marketCap))
    ]),
    about: p?.description ?? null,
    facts: known([
      figure('Industry', (p?.sicDescription ?? '').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())),
      figure('Employees', p?.employees?.toLocaleString('en-US') ?? ''),
      figure('Listed since', p?.listDate?.slice(0, 4) ?? '')
    ]),
    website: p?.homepage ?? null,
    newsQuery: newsQuery(name),
    source: 'For information only, not investment advice. Data: Massive.'
  };
}

export function appCoinPage(c: CryptoCoin, range: string, ranges: readonly string[], points: PricePoint[]) {
  const supply = (n: number | null) => `${formatCompact(n, false)} ${c.symbol}`;
  return {
    asset: appAsset(coinRow(c, nobody)),
    line: [c.symbol, c.rank && `Rank #${c.rank}`].filter(Boolean).join(' · '),
    changeText: `${formatPercent(c.change24h)} in 24 hours`,
    note: 'US dollars',
    chart: chartOf(range, ranges, points),
    figures: known([
      figure('Market cap', formatCompact(c.marketCap)),
      figure('Volume (24h)', formatCompact(c.volume24h)),
      figure('24h high', formatPrice(c.high24h)),
      figure('24h low', formatPrice(c.low24h)),
      figure('7-day change', formatPercent(c.change7d)),
      figure('Circulating supply', c.circulatingSupply === null ? '' : supply(c.circulatingSupply)),
      figure('Max supply', c.maxSupply ? supply(c.maxSupply) : 'No limit'),
      figure('All-time high', formatPrice(c.ath))
    ]),
    about: null,
    facts: [],
    website: null,
    newsQuery: c.name,
    source: 'For information only, not investment advice. Data: CoinGecko.'
  };
}
