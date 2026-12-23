import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ platform }) => ({ hostKnowsCountry: !!platform?.context });
