import type { PageServerLoad } from './$types';
import { diracoPayUrl } from '$lib/server/diracoBank';

/** Where the test version of Diraco Pay is, or empty when this website has none. */
export const load: PageServerLoad = () => ({ diracoPayUrl: diracoPayUrl() });
