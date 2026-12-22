import type { LayoutServerLoad } from './$types';
import { diracoWebUrl, loadCmsSite, loadSharedNavigation } from '$lib/server/cms';

export const load: LayoutServerLoad = async ({ fetch, locals }) => {
  const [site, navigation] = await Promise.all([
    loadCmsSite(fetch),
    loadSharedNavigation(fetch)
  ]);
  const user = locals.user
    ? {
        id: locals.user.id,
        displayName: locals.user.displayName,
        username: locals.user.username,
        email: locals.user.email
      }
    : null;
  return {
    site,
    navigation,
    diracoUrl: diracoWebUrl(),
    user
  };
};
