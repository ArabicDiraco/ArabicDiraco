import type { PageServerLoad } from './$types';
import { appConfig } from '$lib/server/appConfig';

export const load: PageServerLoad = async () => {
  // The app's own App Store address, set in the admin (iPhone app).
  const config = await appConfig();
  return { storeUrl: config?.updateUrl ?? null };
};
