export interface SavedSearch {
  purpose: string;
  category: string;
  city: string;
  query: string;
  minBeds: number;
  minPrice: number;
  maxPrice: number;
}

/** Home page address that repeats a saved search. */
export function savedSearchHref(s: SavedSearch): string {
  const params = new URLSearchParams();
  if (s.purpose !== 'all') params.set('purpose', s.purpose);
  if (s.category !== 'all') params.set('category', s.category);
  if (s.city) params.set('city', s.city);
  if (s.query) params.set('q', s.query);
  if (s.minBeds) params.set('beds', String(s.minBeds));
  if (s.minPrice) params.set('min', String(s.minPrice));
  if (s.maxPrice) params.set('max', String(s.maxPrice));
  return `/?${params}`;
}
