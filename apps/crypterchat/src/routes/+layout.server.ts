import type { LayoutServerLoad } from './$types';
import { diracoWebUrl, loadCmsSite } from '$lib/server/cms';
import { getGlobals } from '$lib/server/crypterStore';

export const load: LayoutServerLoad = async ({ locals, fetch }) => {
  const site = await loadCmsSite(fetch);
  return {
    site,
    globals: getGlobals(),
    user: locals.user,
    country: locals.country,
    diracoUrl: diracoWebUrl()
  };
};
