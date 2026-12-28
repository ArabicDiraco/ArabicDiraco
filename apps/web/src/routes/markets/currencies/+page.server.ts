import type { PageServerLoad } from './$types';
import { getRates } from '$lib/server/markets/currencies';

export const load: PageServerLoad = async () => ({ rates: await getRates().catch(() => null) });
