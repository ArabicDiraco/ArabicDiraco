import type { PageServerLoad } from './$types';
import { listCountries } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async () => ({ countries: (await listCountries(false)).map((c) => ({ name: c.name, flag: c.flag })) });
