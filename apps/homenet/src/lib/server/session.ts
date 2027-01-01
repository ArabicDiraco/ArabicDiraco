import { error } from '@sveltejs/kit';
import { translate } from '$lib/i18n';
import { getOwnProfile, listBlockedIds, type Profile } from './accountStore';

export const ACCOUNT_CLOSED = 'Your account is closed because it broke the rules of HomeNet. Write to desk@homenet.ae if this is not right.';

/** Profile of the signed-in member. Pages under /account are already guarded in hooks.server.ts. */
export async function requireProfile(locals: App.Locals): Promise<Profile> {
  if (!locals.user) error(401, translate(locals.lang, 'Please sign in first.'));
  const profile = await getOwnProfile(locals.user);
  if (profile.banned) error(403, translate(locals.lang, ACCOUNT_CLOSED));
  return profile;
}

export async function optionalProfile(locals: App.Locals): Promise<Profile | null> {
  return locals.user ? getOwnProfile(locals.user) : null;
}

/** Members this visitor blocked: their listings are left out of the pages. */
export async function blockedBy(profile: Profile | null): Promise<Set<string>> {
  return new Set(profile ? await listBlockedIds(profile.id) : []);
}
