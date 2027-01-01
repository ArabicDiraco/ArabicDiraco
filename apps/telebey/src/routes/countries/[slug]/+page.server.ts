import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { slugOf, worksIn } from '$lib/countries';
import { publicPlans } from '$lib/server/publicPlans';
import { listCountries } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async ({ params }) => {
  const country = (await listCountries(false)).find((c) => slugOf(c.name) === params.slug);
  if (!country) error(404, 'Country not found');
  return { country: { name: country.name, flag: country.flag }, plans: (await publicPlans()).filter((p) => worksIn(p, country.name)) };
};
