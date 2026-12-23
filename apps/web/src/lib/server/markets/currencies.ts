import { CURRENCIES, type Rates } from '$lib/markets/currencies';
import { MarketError, cachedForAll } from './cache';
import { coingecko } from './crypto';

/** Currency, gold and silver prices, from CoinGecko's list of exchange rates (each says what one bitcoin costs). */
export function getRates(): Promise<Rates> {
  return cachedForAll('fx:rates', 30 * 60_000, async () => {
    const { rates } = (await coingecko('/exchange_rates')) as { rates?: Record<string, { value?: number }> };
    const perBitcoin = (code: string) => {
      const value = rates?.[code.toLowerCase()]?.value;
      return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
    };
    const dollar = perBitcoin('USD');
    if (!dollar || !perBitcoin('AED')) throw new MarketError();
    const perDollar = Object.fromEntries(
      CURRENCIES.flatMap(({ code }) => {
        const value = perBitcoin(code);
        return value ? [[code, value / dollar]] : [];
      })
    );
    const ounce = (metal: string) => {
      const value = perBitcoin(metal);
      return value ? dollar / value : null;
    };
    return { at: new Date().toISOString(), perDollar, gold: ounce('XAU'), silver: ounce('XAG') };
  });
}
