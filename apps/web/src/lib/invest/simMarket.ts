import type { BrokerageInstrument, BrokerageInstrumentDetail, BrokeragePriceBar, BrokerageQuote } from '@arabicdiraco/sdk';

/**
 * The practice market of a website without an API. The instruments are the ones the API starts with. The prices are
 * made up: they are worked out from the symbol and the time, so everybody sees the same price at the same moment, on
 * the server and in every browser, and nothing has to be kept.
 *
 * A trading day is a weekday in UTC. The weekend counts as the start of Monday, so there is always a price.
 */
const INSTRUMENTS: [symbol: string, name: string, kind: 'stock' | 'etf', exchange: string, sector: string][] = [
  ['AAPL', 'Apple Inc.', 'stock', 'XNAS', 'Technology'],
  ['MSFT', 'Microsoft Corporation', 'stock', 'XNAS', 'Technology'],
  ['NVDA', 'NVIDIA Corporation', 'stock', 'XNAS', 'Technology'],
  ['GOOGL', 'Alphabet Inc.', 'stock', 'XNAS', 'Communication'],
  ['AMZN', 'Amazon.com, Inc.', 'stock', 'XNAS', 'Consumer'],
  ['META', 'Meta Platforms, Inc.', 'stock', 'XNAS', 'Communication'],
  ['TSLA', 'Tesla, Inc.', 'stock', 'XNAS', 'Consumer'],
  ['AMD', 'Advanced Micro Devices, Inc.', 'stock', 'XNAS', 'Technology'],
  ['NFLX', 'Netflix, Inc.', 'stock', 'XNAS', 'Communication'],
  ['AVGO', 'Broadcom Inc.', 'stock', 'XNAS', 'Technology'],
  ['JPM', 'JPMorgan Chase & Co.', 'stock', 'XNYS', 'Financials'],
  ['V', 'Visa Inc.', 'stock', 'XNYS', 'Financials'],
  ['MA', 'Mastercard Incorporated', 'stock', 'XNYS', 'Financials'],
  ['BRK.B', 'Berkshire Hathaway Inc.', 'stock', 'XNYS', 'Financials'],
  ['LLY', 'Eli Lilly and Company', 'stock', 'XNYS', 'Health care'],
  ['JNJ', 'Johnson & Johnson', 'stock', 'XNYS', 'Health care'],
  ['XOM', 'Exxon Mobil Corporation', 'stock', 'XNYS', 'Energy'],
  ['KO', 'The Coca-Cola Company', 'stock', 'XNYS', 'Consumer'],
  ['MCD', "McDonald's Corporation", 'stock', 'XNYS', 'Consumer'],
  ['WMT', 'Walmart Inc.', 'stock', 'XNYS', 'Consumer'],
  ['SPY', 'SPDR S&P 500 ETF Trust', 'etf', 'ARCX', 'Index fund'],
  ['QQQ', 'Invesco QQQ Trust', 'etf', 'XNAS', 'Index fund'],
  ['DIA', 'SPDR Dow Jones Industrial Average ETF', 'etf', 'ARCX', 'Index fund'],
  ['IWM', 'iShares Russell 2000 ETF', 'etf', 'ARCX', 'Index fund']
];

export const HISTORY_DAYS = 265;

// ---------- trading days ----------

const DAY = 86_400_000;
/** A Monday. The first trading day has number 0; the history must be longer than HISTORY_DAYS. */
const FIRST = Date.UTC(2025, 0, 6);
/** How often a price moves in a trading day: every 21 seconds, on Mondays every minute. */
const LEVELS = 12;
const TICKS = 1 << LEVELS;

/** The number of the trading day a moment belongs to. */
export function tradingDay(t: number): number {
  const days = Math.floor((t - FIRST) / DAY);
  const week = Math.floor(days / 7);
  const weekday = days - week * 7;
  return weekday < 5 ? week * 5 + weekday : (week + 1) * 5;
}

const dateOf = (n: number) => FIRST + (Math.floor(n / 5) * 7 + (n - Math.floor(n / 5) * 5)) * DAY;
export const endOfDay = (n: number) => dateOf(n) + DAY;
const startOfDay = (n: number) => endOfDay(n - 1);
const tickAt = (n: number, t: number) => Math.floor(((t - startOfDay(n)) / (endOfDay(n) - startOfDay(n))) * TICKS);
/** The moment a price starts. */
const tickTime = (n: number, i: number) => startOfDay(n) + Math.ceil((i * (endOfDay(n) - startOfDay(n))) / TICKS);

// ---------- chance that is the same everywhere ----------

function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h;
}

const mix = (a: number, b: number) => {
  const h = Math.imul(a ^ Math.imul((b + 0x9e3779b9) | 0, 0x85ebca6b), 0xc2b2ae35);
  return h ^ (h >>> 15);
};

/** The same number for the same seed, around 0 with a spread of 1. */
function chance(seed: number): number {
  let h = Math.imul(seed ^ (seed >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (((h & 0xffff) + (h >>> 16)) / 65535 - 1) * 2.449489742783178;
}

// ---------- prices ----------

interface Day {
  open: number;
  close: number;
}

interface Simulated {
  symbol: string;
  name: string;
  kind: 'stock' | 'etf';
  exchange: string;
  sector: string;
  seed: number;
  start: number;
  /** How much it moves on a normal day: 0.01 is one percent. */
  move: number;
  days: Day[];
  bars: Map<number, BrokeragePriceBar>;
}

const cents = (price: number) => Math.max(0.01, Math.round(price * 100) / 100);

const market = new Map<string, Simulated>(
  INSTRUMENTS.map(([symbol, name, kind, exchange, sector]) => {
    const seed = seedOf(symbol);
    const size = seed >>> 0;
    const move = kind === 'etf' ? 0.007 + (size % 4) / 1000 : 0.011 + (size % 14) / 1000;
    return [symbol, { symbol, name, kind, exchange, sector, seed, start: 20 + (size % 48_000) / 100, move, days: [], bars: new Map() }];
  })
);

/** Opening and closing price of a trading day. Each day goes on from the day before, and slowly back to where it started. */
function dayOf(s: Simulated, n: number): Day {
  while (s.days.length <= n) {
    const k = s.days.length;
    const seed = mix(s.seed, k + 1);
    const before = k ? s.days[k - 1].close : s.start;
    const open = cents(before * Math.exp(chance(mix(seed, -1)) * s.move * 0.25));
    const luck = (chance(mix(seed, -2)) + chance(mix(seed, -3)) + chance(mix(seed, -4))) / Math.sqrt(3);
    s.days.push({ open, close: cents(open * Math.exp(0.0003 + luck * s.move - 0.01 * Math.log(before / s.start))) });
  }
  return s.days[n];
}

/** How far the price of one moment is from the straight line between open and close: halfway points, each a bit off. */
const swing = (s: Simulated, seed: number, node: number, width: number) => (s.move * 0.6 * Math.sqrt(width / TICKS) * chance(mix(seed, node))) / 2;

function priceOfTick(s: Simulated, n: number, i: number): number {
  const { open, close } = dayOf(s, n);
  if (i <= 0) return open;
  const seed = mix(s.seed, n + 1);
  let left = 0;
  let right = TICKS;
  let atLeft = 0;
  let atRight = 0;
  for (let node = 1; ; ) {
    const middle = (left + right) / 2;
    const at = (atLeft + atRight) / 2 + swing(s, seed, node, right - left);
    if (middle === i) return cents(open * Math.exp((i / TICKS) * Math.log(close / open) + at));
    if (i < middle) [right, atRight, node] = [middle, at, node * 2];
    else [left, atLeft, node] = [middle, at, node * 2 + 1];
  }
}

/** Every price of a trading day, the same as `priceOfTick` gives one by one. */
function pricesOf(s: Simulated, n: number): Float64Array {
  const { open, close } = dayOf(s, n);
  const seed = mix(s.seed, n + 1);
  const off = new Float64Array(TICKS + 1);
  let node = 1;
  for (let width = TICKS; width > 1; width /= 2) {
    for (let i = width / 2; i < TICKS; i += width) off[i] = (off[i - width / 2] + off[i + width / 2]) / 2 + swing(s, seed, node++, width);
  }
  const slope = Math.log(close / open) / TICKS;
  const prices = new Float64Array(TICKS);
  prices[0] = open;
  for (let i = 1; i < TICKS; i++) prices[i] = cents(open * Math.exp(i * slope + off[i]));
  return prices;
}

/** The bar of a trading day up to a tick; a whole day is kept. */
function barOf(s: Simulated, n: number, until = TICKS): BrokeragePriceBar {
  const whole = until >= TICKS;
  const kept = whole ? s.bars.get(n) : undefined;
  if (kept) return kept;
  const { open, close } = dayOf(s, n);
  const prices = pricesOf(s, n);
  let high = open;
  let low = open;
  for (let i = 1; i < Math.min(until + 1, TICKS); i++) {
    if (prices[i] > high) high = prices[i];
    if (prices[i] < low) low = prices[i];
  }
  const last = whole ? close : prices[until];
  const usual = 2_000_000 + ((mix(s.seed, -5) >>> 0) % 40_000_000);
  const busy = usual * (1 + chance(mix(mix(s.seed, n + 1), -6)) * 0.16);
  const bar = {
    day: new Date(dateOf(n)).toISOString().slice(0, 10),
    open,
    high: Math.max(high, last),
    low: Math.min(low, last),
    close: last,
    volume: Math.round(busy * (whole ? 1 : until / TICKS))
  };
  if (whole) s.bars.set(n, bar);
  return bar;
}

function quoteOf(s: Simulated, t: number): BrokerageQuote {
  const n = tradingDay(t);
  const i = tickAt(n, t);
  const price = priceOfTick(s, n, i);
  const previousClose = dayOf(s, n - 1).close;
  return {
    price,
    previousClose,
    change: Math.round((price - previousClose) * 100) / 100,
    changePercent: Math.round(((price - previousClose) / previousClose) * 10_000) / 100,
    atUtc: new Date(tickTime(n, i)).toISOString(),
    source: 'simulated'
  };
}

const instrumentOf = (s: Simulated, t: number): BrokerageInstrument => ({
  id: `sim-${s.symbol}`,
  symbol: s.symbol,
  name: s.name,
  kind: s.kind,
  exchange: s.exchange,
  currency: 'USD',
  isin: null,
  sector: s.sector,
  quantityDecimals: 4,
  priceTick: 0.01,
  status: 'active',
  simulationBehaviour: 'fill',
  quote: quoteOf(s, t)
});

// ---------- what pages use ----------

export const simInstruments = (t = Date.now()): BrokerageInstrument[] => [...market.values()].map((s) => instrumentOf(s, t));

export function simInstrument(symbol: string, t = Date.now()): BrokerageInstrument | null {
  const s = market.get(symbol);
  return s ? instrumentOf(s, t) : null;
}

export function simDetail(symbol: string, t = Date.now()): BrokerageInstrumentDetail | null {
  const s = market.get(symbol);
  if (!s) return null;
  const today = tradingDay(t);
  const bars: BrokeragePriceBar[] = [];
  for (let n = today - HISTORY_DAYS + 1; n < today; n++) bars.push(barOf(s, n));
  bars.push(barOf(s, today, tickAt(today, t)));
  const year = bars.slice(-260);
  const month = bars.slice(-31, -1);
  return {
    instrument: instrumentOf(s, t),
    bars,
    high52w: Math.max(...year.map((b) => b.high)),
    low52w: Math.min(...year.map((b) => b.low)),
    averageVolume: Math.round(month.reduce((sum, b) => sum + b.volume, 0) / month.length)
  };
}

/**
 * The first price after `from`, up to and including `to`, for which `reached` is true. `reached` must be about a price
 * being high enough or low enough: days whose highest and lowest price don't reach it are skipped.
 */
export function firstPrice(symbol: string, from: number, to: number, reached: (price: number) => boolean): { price: number; at: number } | null {
  const s = market.get(symbol);
  if (!s || to <= from) return null;
  for (let n = tradingDay(from); n <= tradingDay(to); n++) {
    const { high, low } = barOf(s, n);
    if (!reached(high) && !reached(low)) continue;
    const prices = pricesOf(s, n);
    const start = startOfDay(n) > from ? 0 : tickAt(n, from) + 1;
    const end = endOfDay(n) <= to ? TICKS - 1 : tickAt(n, to);
    for (let i = start; i <= end; i++) if (reached(prices[i])) return { price: prices[i], at: tickTime(n, i) };
  }
  return null;
}
