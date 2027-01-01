import type { PageServerLoad } from './$types';
import { appStoreUrl } from '$lib/server/appStore';

export const load: PageServerLoad = () => ({ appStoreUrl: appStoreUrl() });
