/** What the header search suggests while someone types. */

export interface AssetSuggestion {
  kind: 'stock' | 'crypto';
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  price: number | null;
  changePercent: number | null;
  href: string;
}

export interface StorySuggestion {
  title: string;
  href: string;
  source: string;
  date: string;
  image: string | null;
}

export interface MeetingSuggestion {
  name: string;
  href: string;
  date: string;
  place: string;
}

export interface PropertySuggestion {
  id: string;
  title: string;
  href: string;
  purpose: 'buy' | 'rent';
  category: string;
  city: string;
  neighborhood: string;
  price: number;
  currency: string;
  pricePeriod: 'total' | 'month' | 'year';
  bedrooms: number;
  bathrooms: number;
  image: string | null;
}

/** Something to hear, watch or read. */
export interface MediaSuggestion {
  kind: 'Book' | 'Podcast' | 'Episode' | 'Recording' | 'Radio' | 'TV';
  title: string;
  by: string;
  href: string;
  image?: string | null;
}

export interface PageSuggestion {
  label: string;
  hint: string;
  href: string;
}

export interface Suggestions {
  q: string;
  assets: AssetSuggestion[];
  properties: PropertySuggestion[];
  stories: StorySuggestion[];
  media: MediaSuggestion[];
  meetings: MeetingSuggestion[];
  pages: PageSuggestion[];
}

export const EMPTY_SUGGESTIONS: Suggestions = { q: '', assets: [], properties: [], stories: [], media: [], meetings: [], pages: [] };

/** Words to try on the search page. Each one finds something, also when others don't answer. */
export const EXAMPLES = ['Gold', 'Bitcoin', 'Dubai', 'The Prophet', 'Mortgage', 'Jazz', 'القرآن', 'Sherlock Holmes'];

/**
 * Normalise for matching: lower case, accents and punctuation off. In Arabic the small signs go as well, and letters that
 * are often written for each other become the same one: "اذاعة" finds "إذاعة".
 */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u0640\u064b-\u065f\u0670]/g, '')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ')
    .trim();
}

/** Whether every word of the query is somewhere in the text. "alices" finds "Alice's", "rubaiyat" finds "Rubáiyát". */
export function matches(query: string, text: string): boolean {
  const all = plain(text);
  return plain(query).split(' ').every((w) => all.includes(w));
}

const plain = (s: string) => norm(s.replace(/['’]/g, ''));

/** How close a name is to what someone typed: first what is called that, then what has the words in its name, then whose maker has. */
export function closeness(query: string, title: string, by = ''): number {
  const q = plain(query);
  const name = plain(title);
  if (!q) return 0;
  if (name === q) return 5;
  if (name.startsWith(q)) return 4;
  if (` ${name}`.includes(` ${q}`)) return 3;
  if (matches(query, title)) return 2;
  return matches(query, `${title} ${by}`) ? 1 : 0;
}

/**
 * How well an item matches the query, 0 = not at all. An exact ticker wins ("btc" →
 * Bitcoin), then a ticker or name that starts with the query, then a word in the name.
 */
export function matchScore(q: string, symbol: string, name: string): number {
  const nq = norm(q);
  if (!nq) return 0;
  const sym = norm(symbol);
  const nm = norm(name);
  if (sym === nq) return 100;
  if (nm === nq) return 95;
  if (sym.startsWith(nq)) return 80 - Math.min(sym.length - nq.length, 10);
  if (nm.startsWith(nq)) return 70;
  if (nm.split(' ').some((w) => w.startsWith(nq))) return 55;
  if (nq.length >= 4 && nm.includes(nq)) return 40;
  return 0;
}
