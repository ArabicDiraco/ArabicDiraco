import { loadGeoConfig } from '@arabicdiraco/geo-guard';
import type { LayoutServerLoad } from './$types';
import { langOf } from '$lib/i18n/paths';
import { runsCompany } from '$lib/server/business';
import { getCompany } from '$lib/server/company';
import { unreadNotices } from '$lib/server/notices';
import { emailState } from '$lib/server/ownEmail';
import { contentFor } from '$lib/server/siteContent';
import { diracoWebUrl, loadCmsSite, loadSharedNavigation } from '$lib/server/cms';

export const load: LayoutServerLoad = async ({ fetch, locals, url }) => {
  const [site, navigation, content, unread, runs, company] = await Promise.all([
    loadCmsSite(fetch),
    loadSharedNavigation(fetch),
    contentFor(langOf(url.pathname) ?? locals.lang),
    locals.user ? unreadNotices(locals.user) : 0,
    locals.user ? runsCompany(locals.user) : false,
    getCompany()
  ]);
  const user = locals.user
    ? {
        id: locals.user.id,
        displayName: locals.user.displayName,
        username: locals.user.username,
        email: locals.user.email,
        /** Their address isn't confirmed yet, and it can be. */
        confirm: emailState(locals.user).canConfirm,
        /** They order for a company. */
        runsCompany: runs
      }
    : null;
  return {
    lang: langOf(url.pathname) ?? locals.lang,
    ...content,
    site,
    navigation,
    diracoUrl: diracoWebUrl(),
    user,
    unread,
    company,
    market: { ...locals.market, sells: loadGeoConfig().allowedRegisterCountries }
  };
};
