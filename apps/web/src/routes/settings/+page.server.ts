import { redirect, fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) {
    throw redirect(303, '/login?redirectTo=/settings');
  }

  const [preferences, devices] = await Promise.all([
    locals.w1.getUserPreferences().catch(() => null),
    locals.w1.getDevices().catch(() => [])
  ]);

  return {
    user: locals.user,
    preferences,
    devices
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
      const updated = await locals.w1.updateMe({ displayName, bio, avatarUrl });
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
      await locals.w1.updateUserPreferences({
        autoplayMedia,
        personalizedRecommendations
      });
      return { prefSuccess: true };
    } catch {
      return fail(500, { error: 'Failed to update preferences.' });
    }
  },

  revokeAllSessions: async ({ locals }) => {
    if (!locals.user) return fail(401, { error: 'Unauthorized' });

    try {
      await locals.w1.revokeAllSessions();
      return { securitySuccess: true, message: 'All other device sessions revoked.' };
    } catch {
      return fail(500, { error: 'Failed to revoke sessions.' });
    }
  }
};
