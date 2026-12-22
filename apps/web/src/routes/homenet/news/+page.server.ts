import type { PageServerLoad } from './$types';
import { listNews } from '$lib/server/homenetStore';

export const load: PageServerLoad = async () => {
  const articles = await listNews();
  return { articles };
};
