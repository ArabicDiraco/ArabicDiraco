import type { PageServerLoad } from './$types';
import { getUserFavorites, listProperties } from '$lib/server/homenetStore';

export const load: PageServerLoad = async ({ locals }) => {
  const [favoriteIds, all] = await Promise.all([
    locals.user ? getUserFavorites(locals.user.id) : Promise.resolve([] as string[]),
    listProperties({ status: 'active' })
  ]);
  const favSet = new Set(favoriteIds);
  const items = all.filter((p) => favSet.has(p.id));
  return { items };
};
