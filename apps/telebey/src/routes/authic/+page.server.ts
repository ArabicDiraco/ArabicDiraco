import type { PageServerLoad } from './$types';
import { appStoreUrl } from '$lib/server/appStore';

export const load: PageServerLoad = async ({ locals }) => {
  return {
    appStoreUrl: appStoreUrl(),
    signedIn: Boolean(locals.user)
  };
};
