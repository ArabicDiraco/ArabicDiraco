import type { SearchTab } from './homeStyle';
import { normalizeSearch } from './i18n';
import type { HomeNetProperty } from './types';

/** What a visitor is looking for. The phone app has the same rules in `mobile/lib/search.dart`. */
export interface Wanted {
  tab: SearchTab;
  query: string;
  beds: number;
  min: number;
  max: number;
}

export const ANYTHING: Wanted = { tab: 'all', query: '', beds: 0, min: 0, max: 0 };

const SUM =
  '(?:aed|dhs?|درهم)?\\s*(\\d+(?:\\.\\d+)?\\s*(?:millions?|mln|mio|m|k|thousand|مليون|ملايين|الف|الاف)?)(?=\\s)\\s*(?:aed|dhs?|درهم)?';
const MAX = new RegExp(`\\s(?:under|below|up to|less than|max(?:imum)?|within|اقل من|حتي|تحت|بحد اقصي)\\s+${SUM}`);
const MIN = new RegExp(
  `\\s(?:over|above|from|more than|min(?:imum)?|at least|اكثر من|فوق|بحد ادني)\\s+${SUM}(?!\\s*(?:bed|br|غرف))`
);
const BEDS = /\s(\d)\s*\+?\s*-?\s*(?:bedrooms?|beds?|brs?|bhk|غرف نوم|غرفه نوم|غرف|غرفه)(?=\s)/;
const TWO_BEDS = /\s(?:غرفتي نوم|غرفتين نوم|غرفتين|غرفتا نوم)(?=\s)/;
const KINDS: [SearchTab, RegExp][] = [
  ['rent', /\s(?:for rent|to rent|rent|للايجار|ايجار)(?=\s)/],
  ['buy', /\s(?:for sale|to buy|buy|sale|للبيع|شراء)(?=\s)/],
  ['villa', /\s(?:villas?|houses?|فيلا|فلل)(?=\s)/],
  ['apartment', /\s(?:apartments?|flats?|شقه|شقق)(?=\s)/],
  ['office', /\s(?:offices?|مكتب|مكاتب)(?=\s)/]
];
const FILLERS = /\s(?:a|an|the|in|at|with|and|near|for|home|homes|me|i|want|show|find|في|مع|و|علي|اريد|منزل|منازل)(?=\s)/g;

function sum(text: string): number {
  const unit = text.replace(/[\d.\s]/g, '');
  const times = !unit ? 1 : ['k', 'thousand', 'الف', 'الاف'].includes(unit) ? 1_000 : 1_000_000;
  return Math.round(parseFloat(text) * times);
}

/**
 * Takes rooms, price and kind of home out of the words: "3 bedroom villa, sea view, under 5M" becomes villas with
 * three bedrooms up to 5,000,000, and the words "sea view" stay.
 */
export function understood(wanted: Wanted): Wanted {
  const plain = normalizeSearch(wanted.query)
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660))
    .replace(/(\d)[,٬](?=\d{3})/g, '$1')
    .replace(/[،,;"“”?؟!]/g, ' ');
  let text = ` ${plain} `;
  const out = { ...wanted };
  const take = (what: RegExp): string | null => {
    const found = what.exec(text);
    if (!found) return null;
    text = `${text.slice(0, found.index)} ${text.slice(found.index + found[0].length)}`;
    return found[1] ?? '';
  };

  const max = take(MAX);
  const min = take(MIN);
  if (max !== null) out.max = sum(max);
  if (min !== null) out.min = sum(min);
  const beds = take(BEDS) ?? (take(TWO_BEDS) === null ? null : '2');
  if (beds !== null) out.beds = Number(beds);
  // One kind is chosen; a second one stays a word to look for.
  for (const [kind, words] of KINDS) if (out.tab === 'all' && take(words) !== null) out.tab = kind;
  out.query = text.replace(FILLERS, ' ').trim().replace(/\s+/g, ' ');
  return out;
}

type Searchable = Pick<HomeNetProperty, 'purpose' | 'category' | 'bedrooms' | 'price' | 'searchText'>;

/** `wanted` as `understood` gives it. */
export function fits(wanted: Wanted, p: Searchable): boolean {
  const { tab, beds, min, max } = wanted;
  if ((tab === 'buy' || tab === 'rent') && p.purpose !== tab) return false;
  if (tab === 'villa' && p.category !== 'villa' && p.category !== 'house') return false;
  if (tab === 'apartment' && p.category !== 'apartment') return false;
  if (tab === 'office' && p.category !== 'office' && p.category !== 'plot') return false;
  if (p.bedrooms < beds || p.price < min || (max > 0 && p.price > max)) return false;
  return !wanted.query || wanted.query.split(' ').every((word) => p.searchText?.includes(word));
}

export type HomeOrder = 'new' | 'low' | 'high' | 'large';
export const HOME_ORDERS: Record<HomeOrder, string> = {
  new: 'Newest first',
  low: 'Lowest price first',
  high: 'Highest price first',
  large: 'Largest first'
};

/** Rent per month counts as rent per year, so the two can be compared. */
const cost = (p: Pick<HomeNetProperty, 'price' | 'pricePeriod'>) => (p.pricePeriod === 'month' ? p.price * 12 : p.price);

export function inOrder<T extends Pick<HomeNetProperty, 'price' | 'pricePeriod' | 'areaSqft' | 'createdAt'>>(
  homes: T[],
  order: HomeOrder
): T[] {
  const by: Record<HomeOrder, (a: T, b: T) => number> = {
    new: (a, b) => b.createdAt.localeCompare(a.createdAt),
    low: (a, b) => cost(a) - cost(b),
    high: (a, b) => cost(b) - cost(a),
    large: (a, b) => b.areaSqft - a.areaSqft
  };
  return [...homes].sort(by[order]);
}
