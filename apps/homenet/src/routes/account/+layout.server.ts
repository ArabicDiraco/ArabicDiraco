import type { LayoutServerLoad } from './$types';
import { requireProfile } from '$lib/server/session';

export const load: LayoutServerLoad = async ({ locals }) => ({ profile: await requireProfile(locals) });
