import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) {
    throw redirect(303, '/login?redirectTo=/profile');
  }

  return {
    user: locals.user,
    history: [],
    saved: [],
    subscription: null
  };
};
