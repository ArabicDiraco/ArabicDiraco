import type { PageServerLoad } from './$types';
import { getUserFavorites, listProperties } from '$lib/server/homenetStore';
import { localizeProperty } from '$lib/server/localize';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) return { items: [] };
  const [favoriteIds, all] = await Promise.all([getUserFavorites(locals.user.id), listProperties({ status: 'active' })]);
  const favSet = new Set(favoriteIds);
  return { items: all.filter((p) => favSet.has(p.id)).map((p) => localizeProperty(p, locals.lang)) };
};
