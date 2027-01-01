import type { PageServerLoad } from './$types';
import { listServerConfigs } from '$lib/server/crypterStore';

export const load: PageServerLoad = async ({ locals }) => {
  const server = locals.user ? listServerConfigs(locals.user.id)[0] || null : null;
  return { server };
};
