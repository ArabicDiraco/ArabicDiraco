import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { amountText, convert, goldGram, ratesTime, type Rates } from '$lib/markets/currencies';
import { clearMarketCache } from '$lib/server/markets/cache';
import { getRates } from '$lib/server/markets/currencies';

const rates: Rates = { at: '2026-12-23T18:00:00.000Z', perDollar: { USD: 1, AED: 3.6725, EUR: 0.9 }, gold: 3110.34768, silver: null, goldAt: '2026-12-23T18:00:00.000Z' };

describe('counting with currencies and gold', () => {
  it('goes through the dollar in both directions', () => {
    expect(convert(100, 'USD', 'AED', rates)).toBeCloseTo(367.25);
    expect(convert(367.25, 'AED', 'EUR', rates)).toBeCloseTo(90);
  });

  it('gives nothing for an unknown currency or an amount that is not one', () => {
    expect(convert(1, 'AED', 'XXX', rates)).toBeNull();
    expect(convert(-1, 'AED', 'USD', rates)).toBeNull();
    expect(convert(Number.NaN, 'AED', 'USD', rates)).toBeNull();
  });

  it('knows how much gold is in 24, 22 and 18 karat', () => {
    expect(goldGram(24, 'USD', rates)).toBeCloseTo(100);
    expect(goldGram(22, 'USD', rates)).toBeCloseTo(91.67, 2);
    expect(goldGram(18, 'AED', rates)).toBeCloseTo(275.44, 2);
    expect(goldGram(24, 'AED', { ...rates, gold: null })).toBeNull();
  });

  it('writes small amounts with enough digits, and the time in the UAE', () => {
    expect(amountText(1234.5)).toBe('1,234.50');
    expect(amountText(0.0396)).toBe('0.0396');
    expect(amountText(0.00001117)).toBe('0.000011');
    expect(amountText(null)).toBe('—');
    expect(ratesTime(rates.at)).toBe('23 Dec, 22:00, UAE time');
    expect(ratesTime('2026-12-24')).toBe('24 Dec');
  });
});

describe('the prices of currencies and gold', () => {
  const NOW = new Date('2026-12-24T12:00:00.000Z');
  beforeEach(() => {
    clearMarketCache();
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const COINGECKO = { rates: { usd: { value: 100_000 }, aed: { value: 367_300 }, sar: { value: 376_000 }, egp: { value: 5_000_000 }, xau: { value: 25 }, eur: { value: 'x' } } };
  const DAY = { date: '2026-12-24', usd: { usd: 1, aed: 3.6725, sar: 3.75, qar: 3.64, eur: 0.9, egp: 12, xau: 0.0002, xag: 0.02 } };
  const asked: string[] = [];
  /** `null`: this address doesn't answer. */
  const answer = (byHost: Record<string, unknown>) => {
    asked.length = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      const { host } = new URL(url);
      asked.push(host);
      return byHost[host] ? new Response(JSON.stringify(byHost[host])) : new Response('no', { status: 403 });
    });
  };

  it('are the rates of the day, with gold from this moment', async () => {
    answer({ 'latest.currency-api.pages.dev': DAY, 'api.coingecko.com': COINGECKO });
    const got = await getRates();
    expect(got).toMatchObject({ at: '2026-12-24', goldAt: NOW.toISOString(), gold: 4000, silver: null });
    // The Egyptian pound of the day can't be right, so there the other one counts.
    expect(got.perDollar).toEqual({ USD: 1, AED: 3.6725, SAR: 3.75, QAR: 3.64, EUR: 0.9, EGP: 50 });
  });

  it('are all there when CoinGecko is busy, also from the second address of the list', async () => {
    answer({ 'cdn.jsdelivr.net': DAY });
    const got = await getRates();
    expect(asked).toContain('latest.currency-api.pages.dev');
    expect(got).toMatchObject({ at: '2026-12-24', goldAt: '2026-12-24' });
    expect(got.gold).toBeCloseTo(5000);
    expect(got.silver).toBeCloseTo(50);
  });

  it('come from CoinGecko when the list of the day is missing or a week old', async () => {
    for (const list of [undefined, { ...DAY, date: '2026-12-10' }, { ...DAY, date: 'soon' }]) {
      clearMarketCache();
      answer({ 'latest.currency-api.pages.dev': list, 'api.coingecko.com': COINGECKO });
      expect(await getRates()).toMatchObject({ at: NOW.toISOString(), gold: 4000, perDollar: { USD: 1, AED: 3.673, SAR: 3.76, EGP: 50 } });
    }
  });

  it('are refused when the dollar or the dirham is missing', async () => {
    answer({ 'api.coingecko.com': { rates: { usd: { value: 100_000 } } } });
    await expect(getRates()).rejects.toThrow('not available');
    answer({});
    await expect(getRates()).rejects.toThrow('not available');
  });
});
