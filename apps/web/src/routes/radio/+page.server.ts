import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  const stations = await locals.w1.getRadioStations().catch(() => []);
  return { stations };
};
