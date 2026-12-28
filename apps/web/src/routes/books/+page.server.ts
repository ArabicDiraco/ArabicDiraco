import type { PageServerLoad } from './$types';

const PAGE = 24;

export const load: PageServerLoad = async ({ locals, url }) => {
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const genre = url.searchParams.get('genre') || undefined;
  const query = url.searchParams.get('q') || undefined;

  const booksRes = await locals.arabicdiraco.getBooks({
    page,
    pageSize: PAGE,
    genre,
    query
  }).catch(() => ({ items: [], totalCount: 0 }));

  return {
    books: booksRes.items,
    totalCount: booksRes.totalCount,
    currentPage: page,
    pageSize: PAGE,
    selectedGenre: genre,
    searchQuery: query
  };
};
