import type { LayoutServerLoad } from './$types';
import { diracoWebUrl, loadCmsSite, loadSharedNavigation } from '$lib/server/cms';
import { countUnread } from '$lib/server/accountStore';
import { optionalProfile } from '$lib/server/session';
import { currentSettings } from '$lib/server/settingsStore';
import { publicSiteUrl } from '$lib/server/homenetApi';

export const load: LayoutServerLoad = async ({ fetch, locals, url, untrack, depends }) => {
  depends('homenet:account');
  const [site, navigation, member] = await Promise.all([
    loadCmsSite(fetch, locals.lang),
    loadSharedNavigation(fetch, locals.lang),
    optionalProfile(locals).then(
      async (p) => p && { displayName: p.displayName, avatarUrl: p.avatarUrl, unread: await countUnread(p.id) }
    )
  ]);

  return {
    settings: currentSettings(),
    site,
    navigation,
    siteOrigin: untrack(() => publicSiteUrl(url.origin)),
    diracoUrl: diracoWebUrl(),
    member
  };
};
