import { json } from '@sveltejs/kit';
import { BANNERS, SEARCH_TABS, SECTIONS, THEMES, type BannerKey, type ThemeKey } from '$lib/homeStyle';
import { translate } from '$lib/i18n';
import { listingState } from '$lib/types';
import { getPublicProfile, listBlocked, listConversations, type Profile } from './accountStore';
import { contactOf } from './contact';
import { getUserFavorites, listAdvisedFor, listLeadsFor, listProperties, listSavedSearches, type HomeNetProperty } from './homenetStore';
import { qrBits } from './qr';
import { currentSettings } from './settingsStore';

/** Answers for the phone app are about one member, so no copy may be kept on the way. */
export const reply = (body: unknown, status = 200) => json(body, { status, headers: { 'cache-control': 'no-store' } });

/** `error` is a translation key. */
export const problem = (locals: App.Locals, error: string, status = 400) =>
  reply({ error: translate(locals.lang, error) }, status);

/** A home as its owner and its advisor see it, also while it is not online. */
const ownHome = ({ ar: _ar, agent: _agent, review, ...item }: HomeNetProperty) => ({
  ...item,
  state: listingState({ ...item, review }),
  permitQr: item.permitUrl ? qrBits(item.permitUrl) : null
});

/** Everything the app shows about the signed-in member. */
export async function memberData(user: App.SessionUser, profile: Profile, lang: App.Locals['lang']) {
  const [favorites, searches, listings, advised, leads, chats, blocked, active] = await Promise.all([
    getUserFavorites(user.id),
    listSavedSearches(user.id),
    listProperties({ ownerId: profile.id, includeAllStatuses: true }),
    profile.agent?.verified ? listAdvisedFor(profile.id) : [],
    listLeadsFor(profile.id),
    listConversations(profile.id),
    listBlocked(profile.id),
    listProperties({ status: 'active' })
  ]);
  const sellers = [...new Set(active.filter((p) => !contactOf(p).advisor).flatMap((p) => p.ownerId ?? []))];
  const phones = (await Promise.all(sellers.map(getPublicProfile))).flatMap((s) => (s?.phone ? [[s.id, s.phone]] : []));
  const owners = await Promise.all(advised.map((p) => getPublicProfile(p.ownerId!)));
  const { colors, bannerImage } = currentSettings();
  const style = profile.homeStyle;
  const colours = (key: ThemeKey) => (key === 'custom' ? colors : THEMES[key]);
  const banners = (Object.keys(BANNERS) as BannerKey[]).filter((key) => key !== 'custom' || bannerImage);
  return {
    profile: { ...profile, homeStyle: undefined },
    favorites,
    searches,
    listings: listings.map(ownHome),
    advised: advised.map((p, i) => ({ ...ownHome(p), ownerName: owners[i]?.displayName ?? '' })),
    requests: leads.map(({ id, propertyId, propertyTitle, name, email, phone, message, preferredDate, createdAt }) => ({
      id,
      propertyId,
      propertyTitle,
      name,
      email,
      phone,
      message,
      preferredDate,
      createdAt
    })),
    chats,
    blocked,
    phones: Object.fromEntries(phones),
    style: {
      ...style,
      themes: (Object.keys(THEMES) as ThemeKey[]).map((key) => ({
        key,
        label: translate(lang, THEMES[key].label),
        panel: colours(key).panel,
        action: colours(key).action
      })),
      banners: banners.map((key) => ({
        key,
        label: translate(lang, BANNERS[key].label),
        src: key === 'dubai' ? 'dubai' : key === 'custom' ? bannerImage : BANNERS[key].src
      })),
      tabs: Object.entries(SEARCH_TABS).map(([key, label]) => ({ key, label: translate(lang, label) })),
      allSections: Object.entries(SECTIONS).map(([key, label]) => ({ key, label: translate(lang, label) }))
    }
  };
}
