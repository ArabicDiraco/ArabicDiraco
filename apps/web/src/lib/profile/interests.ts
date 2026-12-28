/** Topics a member can show on their public profile. */
export const interestOptions = [
  { id: 'news', label: 'News', blurb: 'Stories from here and elsewhere', href: '/news' },
  { id: 'podcasts', label: 'Podcasts', blurb: 'Shows in English and Arabic', href: '/podcasts' },
  { id: 'radio', label: 'Live radio', blurb: 'Stations to play all day', href: '/radio' },
  { id: 'tv', label: 'TV & video', blurb: 'News channels, live', href: '/tv' },
  { id: 'books', label: 'Books', blurb: 'Classics to read for free', href: '/books' },
  { id: 'audio', label: 'Audio', blurb: 'Audiobooks and music', href: '/audio' }
] as const;

export type InterestId = (typeof interestOptions)[number]['id'];

export function cleanInterests(values: unknown): InterestId[] {
  const allowed = new Set<string>(interestOptions.map((o) => o.id));
  const list = Array.isArray(values) ? values : [];
  return [...new Set(list.map(String).filter((v) => allowed.has(v)))] as InterestId[];
}
