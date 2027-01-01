import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getCaseStudy } from '$lib/server/crypterStore';

export const load: PageServerLoad = async ({ params }) => {
  const item = getCaseStudy(params.id);
  if (!item) throw error(404, 'Case study not found');
  return { item };
};
