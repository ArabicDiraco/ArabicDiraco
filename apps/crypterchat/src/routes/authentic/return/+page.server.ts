import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
  if (locals.user) redirect(303, '/');
  setHeaders({ 'cache-control': 'no-store' });
  return {};
};
