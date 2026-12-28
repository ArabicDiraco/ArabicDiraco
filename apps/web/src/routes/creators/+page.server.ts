import { makers } from '$lib/server/makers';
import type { PageServerLoad } from './$types';

const PAGE = 24;

export const load: PageServerLoad = async ({ locals, url }) => {
  const page = Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
  const query = url.searchParams.get('q')?.trim() || undefined;
  const [people, groups] = await Promise.all([
    locals.arabicdiraco.getCreators({ page, pageSize: PAGE, query }).catch(() => ({ items: [], totalCount: 0 })),
    page > 1 || query ? [] : makers(locals.arabicdiraco)
  ]);
  return { people: people.items, pages: Math.ceil(people.totalCount / PAGE), page, query, groups };
};
