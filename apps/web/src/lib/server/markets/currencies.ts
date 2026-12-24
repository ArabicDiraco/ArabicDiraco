import { CURRENCIES, type Rates } from '$lib/markets/currencies';
import { MarketError, cachedForAll, getJson } from './cache';
import { coingecko } from './crypto';

/** What one US dollar buys, by code. XAU and XAG are ounces of gold and silver. */
interface RateList {
  /** A time, or only the day for a list that comes once a day. */
  at: string;
  buys: (code: string) => number | null;
}

const positive = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null);

/** CoinGecko says what one bitcoin costs in each currency. New every few minutes, but not for every country. */
async function fromCoinGecko(): Promise<RateList> {
  const { rates } = (await coingecko('/exchange_rates')) as { rates?: Record<string, { value?: number }> };
  const bitcoin = (code: string) => positive(rates?.[code.toLowerCase()]?.value);
  const dollar = bitcoin('USD');
  if (!dollar) throw new MarketError();
  return {
    at: new Date().toISOString(),
    buys: (code) => {
      const value = bitcoin(code);
      return value && value / dollar;
    }
  };
}

/**
 * An open list (CC0, github.com/fawazahmed0/exchange-api) with two hundred currencies, made once a day.
 * The second address has the same list, but it can be a few days old.
 */
const OF_THE_DAY = [
  'https://latest.currency-api.pages.dev/v1/currencies/usd.min.json',
  'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json'
];
const TOO_OLD = 8 * 86_400_000;

async function ofTheDay(): Promise<RateList> {
  const list = (await getJson(OF_THE_DAY[0]).catch(() => getJson(OF_THE_DAY[1]))) as { date?: string; usd?: Record<string, number> };
  const at = String(list?.date);
  if (!/^\d{4}-\d\d-\d\d$/.test(at) || !(Date.now() - Date.parse(at) < TOO_OLD)) throw new MarketError();
  return { at, buys: (code) => positive(list.usd?.[code.toLowerCase()]) };
}

/** Two lists of the same day never differ this much, so then one of them is wrong. */
const agree = (a: number, b: number) => Math.abs(a / b - 1) < 0.05;

/**
 * Currencies, gold and silver. The list of the day is exact for currencies that are tied to the dollar, like most in the
 * Gulf; gold moves all day, so that comes from CoinGecko. When one of the two doesn't answer, the other has everything.
 */
export function getRates(): Promise<Rates> {
  return cachedForAll('fx:lists', 30 * 60_000, async () => {
    const [day, now] = await Promise.all([ofTheDay().catch(() => null), fromCoinGecko().catch(() => null)]);
    const perDollar = Object.fromEntries(
      CURRENCIES.flatMap(({ code }) => {
        const [a, b] = [day?.buys(code), now?.buys(code)];
        const value = a && b && !agree(a, b) ? b : (a ?? b);
        return value ? [[code, value]] : [];
      })
    );
    const money = day ?? now;
    if (!money || !perDollar.USD || !perDollar.AED) throw new MarketError();
    const metals = now?.buys('XAU') ? now : money;
    const ounce = (metal: string) => {
      const value = metals.buys(metal);
      return value ? 1 / value : null;
    };
    return { at: money.at, perDollar, gold: ounce('XAU'), silver: ounce('XAG'), goldAt: metals.at };
  });
}
