import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
  const query = url.searchParams.get('q')?.trim() || '';
  const type = url.searchParams.get('type') || undefined;
  const page = parseInt(url.searchParams.get('page') || '1', 10);

  if (!query) {
    return {
      query: '',
      type,
      results: null
    };
  }

  const results = await locals.arabicdiraco.search(query, type, page).catch(() => ({
    query,
    articles: [],
    podcasts: [],
    episodes: [],
    audio: [],
    books: [],
    creators: [],
    radio: []
  }));

  return {
    query,
    type,
    results
  };
};
