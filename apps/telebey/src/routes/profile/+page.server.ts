import type { PageServerLoad } from './$types';
import { emailState } from '$lib/server/ownEmail';
import { listDevices } from '$lib/server/sessions';
import { getUserProfile } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async ({ locals }) => {
  const { user } = locals;
  if (!user) return { profile: null, devices: [], address: null };
  const [profile, devices] = await Promise.all([getUserProfile(user), listDevices(user.id, user.session)]);
  return { profile, devices, address: emailState(user) };
};
