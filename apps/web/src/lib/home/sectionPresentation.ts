import type { HomeFeedSection, UnifiedContentItem } from '@arabicdiraco/sdk';
import { articleHref } from '$lib/news/articleView';

/** Where something of this kind is on the website. */
export function itemHref(item: Pick<UnifiedContentItem, 'type' | 'id'>): string {
  const type = (item.type || '').toLowerCase();
  if (type === 'article') {
    if (item.id.startsWith('/article/')) return item.id;
    return articleHref({ id: item.id, slug: item.id });
  }
  if (type === 'podcast' || type === 'podcastepisode') return `/podcasts/${item.id}`;
  if (type === 'book') return `/books/${item.id}`;
  if (type === 'radiostation') return `/radio/${item.id}`;
  return `/audio/${item.id}`;
}

/** The page with more like a list from the home feed. */
export function sectionHref(section: Pick<HomeFeedSection, 'title' | 'contentType'>): string {
  const type = section.contentType.toLowerCase();
  if (type === 'article') return '/news';
  if (type === 'podcast') return '/podcasts';
  if (type === 'book') return '/books';
  if (type === 'radiostation') return '/radio';
  if (type === 'audio' || type === 'audiotrack') return '/audio';
  return '/discover';
}

/** What a list from the home feed is called here. */
export function sectionHeading(section: Pick<HomeFeedSection, 'title' | 'contentType'>): string {
  const title = section.title.toLowerCase();
  const type = section.contentType.toLowerCase();
  if (title.includes('breaking')) return 'Breaking news';
  if (title.includes('recommended news') || type === 'article') return 'Latest stories';
  if (title.includes('continue')) return section.title;
  if (title.includes('podcast')) return 'Podcasts';
  if (title.includes('trending')) return 'Popular now';
  if (title.includes('featured')) return 'Featured';
  if (title.includes('creator')) return 'New from creators';
  if (title.includes('audio') || type === 'audiotrack') return 'Audio';
  if (title.includes('book') || type === 'book') return 'Books';
  if (title.includes('radio') || type === 'radiostation') return 'Live radio';
  return section.title;
}
