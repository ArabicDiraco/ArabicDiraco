import type { Article } from '@arabicdiraco/sdk';

/** Sections shown as tabs on the news pages. */
export const newsCategories = [
  { name: 'All', slug: '' },
  { name: 'World', slug: 'world' },
  { name: 'Business', slug: 'business' },
  { name: 'Technology', slug: 'technology' },
  { name: 'Science', slug: 'science' },
  { name: 'Culture', slug: 'culture' },
  { name: 'Opinion', slug: 'opinion' }
];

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

export function shortDate(d: string | undefined): string {
  if (!d) return '';
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function longDate(d: string | undefined): string {
  if (!d) return '';
  return new Date(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

/** "Wednesday, December 9" – the small date line above the page title. */
export function todayLine(now = new Date()): string {
  return now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}
