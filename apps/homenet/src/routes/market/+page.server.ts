import type { PageServerLoad } from './$types';
import { AREAS, BEDS, CITY, PERIOD, PRICE_INDEX, SOURCES } from '$lib/server/dubaiMarket';

export const load: PageServerLoad = ({ locals }) => ({
  areas: AREAS.map(({ en, ar, ...figures }) => ({ name: locals.lang === 'ar' ? ar : en, ...figures })),
  beds: BEDS,
  city: CITY,
  period: PERIOD,
  index: PRICE_INDEX,
  sources: SOURCES
});
