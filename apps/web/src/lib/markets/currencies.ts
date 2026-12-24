/** Currencies and gold: which ones the website shows and how it counts. The prices come from `$lib/server/markets/currencies`. */

export interface Rates {
  /** From when the currencies are: a time, or only the day ("2026-12-24"). */
  at: string;
  /** What one US dollar is worth in each currency. */
  perDollar: Record<string, number>;
  /** What one troy ounce costs in US dollars. */
  gold: number | null;
  silver: number | null;
  /** From when gold and silver are. */
  goldAt: string;
}

export interface Currency {
  code: string;
  name: string;
}

/** The dirham and the big three, the Arab world, then the rest of the world. Only what the source has a price for. */
export const CURRENCIES: Currency[] = [
  { code: 'AED', name: 'UAE dirham' },
  { code: 'USD', name: 'US dollar' },
  { code: 'EUR', name: 'Euro' },
  { code: 'GBP', name: 'British pound' },
  { code: 'SAR', name: 'Saudi riyal' },
  { code: 'KWD', name: 'Kuwaiti dinar' },
  { code: 'QAR', name: 'Qatari riyal' },
  { code: 'BHD', name: 'Bahraini dinar' },
  { code: 'OMR', name: 'Omani rial' },
  { code: 'JOD', name: 'Jordanian dinar' },
  { code: 'EGP', name: 'Egyptian pound' },
  { code: 'LBP', name: 'Lebanese pound' },
  { code: 'IQD', name: 'Iraqi dinar' },
  { code: 'MAD', name: 'Moroccan dirham' },
  { code: 'DZD', name: 'Algerian dinar' },
  { code: 'TND', name: 'Tunisian dinar' },
  { code: 'INR', name: 'Indian rupee' },
  { code: 'PKR', name: 'Pakistani rupee' },
  { code: 'BDT', name: 'Bangladeshi taka' },
  { code: 'LKR', name: 'Sri Lankan rupee' },
  { code: 'NPR', name: 'Nepalese rupee' },
  { code: 'PHP', name: 'Philippine peso' },
  { code: 'IDR', name: 'Indonesian rupiah' },
  { code: 'TRY', name: 'Turkish lira' },
  { code: 'KES', name: 'Kenyan shilling' },
  { code: 'NGN', name: 'Nigerian naira' },
  { code: 'ZAR', name: 'South African rand' },
  { code: 'CHF', name: 'Swiss franc' },
  { code: 'CAD', name: 'Canadian dollar' },
  { code: 'AUD', name: 'Australian dollar' },
  { code: 'JPY', name: 'Japanese yen' },
  { code: 'CNY', name: 'Chinese yuan' },
  { code: 'SGD', name: 'Singapore dollar' }
];

const GRAMS_PER_OUNCE = 31.1034768;

/** How gold is sold in the Gulf, purest first. */
export const KARATS = [24, 22, 21, 18] as const;

export function convert(amount: number, from: string, to: string, rates: Rates): number | null {
  const a = rates.perDollar[from];
  const b = rates.perDollar[to];
  if (!Number.isFinite(amount) || amount < 0 || !a || !b) return null;
  return (amount / a) * b;
}

/** One gram of gold in this currency at the world market price, without the shop's costs. */
export function goldGram(karat: number, currency: string, rates: Rates): number | null {
  if (!rates.gold) return null;
  return convert((rates.gold / GRAMS_PER_OUNCE) * (karat / 24), 'USD', currency, rates);
}

/** "1,234.50", with more digits for small amounts so that they don't all become 0.00. */
export function amountText(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const size = Math.abs(value);
  const digits = size === 0 || size >= 1 ? 2 : size >= 0.01 ? 4 : 6;
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** "24 Dec, 16:05, UAE time", or only the day. The same for everybody, so the server and the browser write the same time. */
export function ratesTime(at: string): string {
  const day = { day: 'numeric', month: 'short', timeZone: 'Asia/Dubai' } as const;
  if (/^\d{4}-\d\d-\d\d$/.test(at)) return new Date(at).toLocaleString('en-GB', day);
  return `${new Date(at).toLocaleString('en-GB', { ...day, hour: '2-digit', minute: '2-digit' })}, UAE time`;
}
