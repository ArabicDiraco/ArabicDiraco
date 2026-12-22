import type { PageServerLoad } from './$types';
import { AREAS, BEDS, CITY, PERIOD, PRICE_INDEX, SOURCES } from '$lib/server/dubaiMarket';

export const load: PageServerLoad = () => ({
  areas: AREAS.map(({ en, ...figures }) => ({ name: en, ...figures })),
  beds: BEDS,
  city: CITY,
  period: PERIOD,
  index: PRICE_INDEX,
  sources: SOURCES
});
