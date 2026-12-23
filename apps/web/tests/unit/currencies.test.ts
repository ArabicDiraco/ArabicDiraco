import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { amountText, convert, goldGram, ratesTime, type Rates } from '$lib/markets/currencies';
import { clearMarketCache } from '$lib/server/markets/cache';
import { getRates } from '$lib/server/markets/currencies';

const rates: Rates = { at: '2026-12-23T18:00:00.000Z', perDollar: { USD: 1, AED: 3.6725, EUR: 0.9 }, gold: 3110.34768, silver: null };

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
  });
});

describe('the prices from CoinGecko', () => {
  beforeEach(clearMarketCache);
  afterEach(() => vi.unstubAllGlobals());
  const answer = (rates: unknown) => vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ rates })));

  it('are counted from what one bitcoin costs', async () => {
    answer({ usd: { value: 100_000 }, aed: { value: 367_250 }, xau: { value: 25 }, eur: { value: 'x' } });
    const got = await getRates();
    expect(got.perDollar).toEqual({ USD: 1, AED: 3.6725 });
    expect(got.gold).toBe(4000);
    expect(got.silver).toBeNull();
  });

  it('are refused when the dollar or the dirham is missing', async () => {
    answer({ usd: { value: 100_000 } });
    await expect(getRates()).rejects.toThrow('not available');
  });
});
