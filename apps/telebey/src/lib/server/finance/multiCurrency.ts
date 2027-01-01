/**
 * Multi-Currency Financial Engine (Next Level 07 — Section 8).
 * Supports AED, SAR, EUR, USD, GBP with documented timestamped FX rates and
 * banker's/half-up minor-unit rounding. Never mutates original transaction currencies.
 */

export type SupportedCurrency = 'AED' | 'SAR' | 'EUR' | 'USD' | 'GBP';

export interface CurrencyMetadata {
  code: SupportedCurrency;
  symbol: string;
  minorUnits: number; // 2 decimal places for all 5
  fxPerUsd: number;
  rateTimestamp: string;
  source: string;
}

const RATE_TIMESTAMP = '2026-12-29T00:00:00.000Z';

export const CURRENCY_TABLE: Record<SupportedCurrency, CurrencyMetadata> = {
  USD: { code: 'USD', symbol: '$', minorUnits: 2, fxPerUsd: 1.0, rateTimestamp: RATE_TIMESTAMP, source: 'telebey-treasury-ref' },
  AED: { code: 'AED', symbol: 'AED', minorUnits: 2, fxPerUsd: 3.6725, rateTimestamp: RATE_TIMESTAMP, source: 'cbuae-peg-ref' },
  SAR: { code: 'SAR', symbol: 'SAR', minorUnits: 2, fxPerUsd: 3.75, rateTimestamp: RATE_TIMESTAMP, source: 'sama-peg-ref' },
  EUR: { code: 'EUR', symbol: '€', minorUnits: 2, fxPerUsd: 0.92, rateTimestamp: RATE_TIMESTAMP, source: 'ecb-ref' },
  GBP: { code: 'GBP', symbol: '£', minorUnits: 2, fxPerUsd: 0.79, rateTimestamp: RATE_TIMESTAMP, source: 'boe-ref' }
};

export const SUPPORTED_CURRENCIES = Object.keys(CURRENCY_TABLE) as SupportedCurrency[];

export function isSupportedCurrency(code: string): code is SupportedCurrency {
  return Object.hasOwn(CURRENCY_TABLE, code.toUpperCase());
}

export function normalizeCurrency(code?: string | null): SupportedCurrency {
  const up = String(code ?? 'USD').trim().toUpperCase();
  if (isSupportedCurrency(up)) return up;
  throw new Error(`Unsupported currency "${code}". Supported: ${SUPPORTED_CURRENCIES.join(', ')}.`);
}

export function convertCurrencyMinor(amountMinor: number, from: SupportedCurrency, to: SupportedCurrency) {
  const fromMeta = CURRENCY_TABLE[from];
  const toMeta = CURRENCY_TABLE[to];
  if (from === to) {
    return {
      originalAmountMinor: Math.round(amountMinor),
      originalCurrency: from,
      convertedAmountMinor: Math.round(amountMinor),
      targetCurrency: to,
      exchangeRate: 1,
      rateTimestamp: toMeta.rateTimestamp
    };
  }
  const usdValue = amountMinor / fromMeta.fxPerUsd;
  const convertedAmountMinor = Math.round(usdValue * toMeta.fxPerUsd);
  const exchangeRate = Number((toMeta.fxPerUsd / fromMeta.fxPerUsd).toFixed(6));

  return {
    originalAmountMinor: Math.round(amountMinor),
    originalCurrency: from,
    convertedAmountMinor,
    targetCurrency: to,
    exchangeRate,
    rateTimestamp: toMeta.rateTimestamp
  };
}

export function formatCurrencyMinor(amountMinor: number, currency: SupportedCurrency): string {
  return `${currency} ${(amountMinor / 100).toFixed(2)}`;
}
