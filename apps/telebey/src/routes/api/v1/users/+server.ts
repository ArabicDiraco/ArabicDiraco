import type { RequestHandler } from './$types';
import { listMobileDevices, v1Error, v1Ok } from '$lib/server/apiV1';
import { getUserProfile, saveUserProfile } from '$lib/server/telebeySiteStore';

export const GET: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  const [profile, mobileDevices] = await Promise.all([getUserProfile(user), listMobileDevices(user.id)]);
  return v1Ok(event, { profile, mobileDevices }, 200, { 'cache-control': 'private, no-store' });
};

export const PATCH: RequestHandler = async (event) => {
  const user = event.locals.user;
  if (!user) return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  try {
    const body = (await event.request.json()) as {
      phone?: string;
      preferredApn?: string;
      billingAlerts?: boolean;
      language?: string;
    };
    const profile = await saveUserProfile(user, body);
    return v1Ok(event, { profile }, 200, { 'cache-control': 'private, no-store' });
  } catch (err) {
    return v1Error(event, 400, 'VALIDATION_ERROR', err instanceof Error ? err.message : 'Could not update profile.');
  }
};
