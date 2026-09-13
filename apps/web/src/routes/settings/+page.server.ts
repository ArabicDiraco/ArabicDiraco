import { redirect, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
  getSitePreferences,
  revokeOtherSessions,
  updateSitePreferences,
  updateSiteProfile
} from '$lib/server/siteAuth';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) {
    throw redirect(303, '/login?redirectTo=/settings');
  }

  const preferences = await getSitePreferences(locals.user.id).catch(() => ({
    autoplayMedia: true,
    personalizedRecommendations: true
  }));

  return {
    user: locals.user,
    preferences,
    devices: []
  };
};

export const actions: Actions = {
  updateProfile: async ({ request, locals }) => {
    if (!locals.user) return fail(401, { error: 'Unauthorized' });

    const formData = await request.formData();
    const displayName = formData.get('displayName')?.toString()?.trim();
    const bio = formData.get('bio')?.toString()?.trim();
    const avatarUrl = formData.get('avatarUrl')?.toString()?.trim();

    try {
      const updated = await updateSiteProfile(locals.user.id, { displayName, bio, avatarUrl });
      return { profileSuccess: true, updated };
    } catch {
      return fail(500, { error: 'Failed to update profile.' });
    }
  },

  updatePreferences: async ({ request, locals }) => {
    if (!locals.user) return fail(401, { error: 'Unauthorized' });

    const formData = await request.formData();
    const autoplayMedia = formData.get('autoplayMedia') === 'on';
    const personalizedRecommendations = formData.get('personalizedRecommendations') === 'on';

    try {
      await updateSitePreferences(locals.user.id, {
        autoplayMedia,
        personalizedRecommendations
      });
      return { prefSuccess: true };
    } catch {
      return fail(500, { error: 'Failed to update preferences.' });
    }
  },

  revokeAllSessions: async ({ locals }) => {
    if (!locals.user || !locals.siteSessionToken) return fail(401, { error: 'Unauthorized' });

    try {
      await revokeOtherSessions(locals.user.id, locals.siteSessionToken);
      return { securitySuccess: true, message: 'All other device sessions revoked.' };
    } catch {
      return fail(500, { error: 'Failed to revoke sessions.' });
    }
  }
};
