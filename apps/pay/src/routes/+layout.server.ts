import type { LayoutServerLoad } from './$types';
import { TEST_MODE } from '$lib/server/store';
import { accountUrl } from '$lib/server/centralAuth';

export const load: LayoutServerLoad = async ({ locals }) => ({
  testMode: TEST_MODE,
  user: locals.user,
  accountUrl: accountUrl()
});
