import type { Article } from '@arabicdiraco/sdk';

/** Sections shown as tabs on the news pages. */
/** Stories in Arabic have a place of their own: the other subjects are in English. */
export const ARABIC = 'arabic';

export const newsCategories = [
  { name: 'All', slug: '' },
  { name: 'بالعربية', slug: ARABIC },
  { name: 'World', slug: 'world' },
  { name: 'Business', slug: 'business' },
  { name: 'Technology', slug: 'technology' },
  { name: 'Science', slug: 'science' },
  { name: 'Culture', slug: 'culture' },
  { name: 'Analysis', slug: 'opinion' }
];

export type Lang = 'en' | 'ar';
const LOCALES: Record<Lang, string> = { en: 'en-US', ar: 'ar-AE' };

/** The language a headline is written in. */
export const langOf = (text: string): Lang => (/[\u0600-\u06ff]/.test(text) ? 'ar' : 'en');

export function categoryHref(slug: string): string {
  return slug ? `/news/category/${encodeURIComponent(slug)}` : '/news';
}

export function articleImage(a: Article): string | undefined {
  return a.heroImageUrl || a.coverImageUrl || undefined;
}

/** The API sends the category either as a name or as { name, slug }. */
export function categoryName(a: Article): string | undefined {
  const c = a.category as unknown;
  if (typeof c === 'string') return c;
  if (c && typeof c === 'object' && 'name' in c) return String((c as { name: string }).name);
  return a.categoryNames?.[0];
}

export function categorySlug(a: Article): string | undefined {
  const c = a.category as unknown;
  if (c && typeof c === 'object' && 'slug' in c) return String((c as { slug: string }).slug);
  const name = categoryName(a);
  return name ? name.toLowerCase().replace(/[^a-z0-9]+/g, '-') : undefined;
}

export function authorName(a: Article): string {
  return a.author?.displayName || a.authorName || 'Arabic Diraco Newsroom';
}

export function authorAvatar(a: Article): string | undefined {
  return a.author?.avatarUrl || a.authorAvatarUrl || undefined;
}

export function authorUsername(a: Article): string | undefined {
  return a.author?.username || a.authorUsername || undefined;
}

export function shortDate(d: string | undefined, lang: Lang = 'en'): string {
  if (!d) return '';
  return new Date(d).toLocaleDateString(LOCALES[lang], { month: 'short', day: 'numeric' });
}

export function longDate(d: string | undefined, lang: Lang = 'en'): string {
  if (!d) return '';
  return new Date(d).toLocaleDateString(LOCALES[lang], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

/** "Wednesday, December 9" – the small date line above the page title. */
export function todayLine(lang: Lang = 'en', now = new Date()): string {
  return now.toLocaleDateString(LOCALES[lang], { weekday: 'long', month: 'long', day: 'numeric' });
}

/**
 * A story from our newsroom, or one from another publisher: that one has a page here with its summary and a link to
 * `externalUrl`, where it is read. `byline`: who wrote it, when its publisher says so.
 */
export type NewsItem = Article & { externalUrl?: string; sourceName?: string; byline?: string };

export function isExternal(a: Article): boolean {
  return Boolean((a as NewsItem).externalUrl);
}

function fnv1a32(input: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministic `{ hash, idNumber }` pair for any article (both CMS and RSS),
 * producing clean on-site URLs like `/article/a4f9c12e80/58392014`.
 */
export function articleRouteParts(
  a: Pick<Article, 'id' | 'slug'> & { externalUrl?: string }
): { hash: string; idNumber: string } {
  const key = ((a as NewsItem).externalUrl || a.slug || a.id || 'story').trim();
  const h1 = fnv1a32(key, 2166136261);
  const h2 = fnv1a32(`ad:${key}`, 3735928559);
  const hash = (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).slice(0, 10);
  const numeric = 10_000_000 + (((h1 ^ Math.imul(h2, 2654435761)) >>> 0) % 90_000_000);
  return { hash, idNumber: String(numeric) };
}

export function articleHref(a: Pick<Article, 'id' | 'slug'> & { externalUrl?: string }): string {
  const { hash, idNumber } = articleRouteParts(a);
  return `/article/${hash}/${idNumber}`;
}

/** Every story opens its page here first; from there an outside story links to its publisher. */
export function linkAttrs(_a: Article): Record<string, string> {
  return {};
}

/** Small label above a headline: the publisher for outside stories, else the section. */
export function kicker(a: Article): string {
  return (a as NewsItem).sourceName || categoryName(a) || 'News';
}
