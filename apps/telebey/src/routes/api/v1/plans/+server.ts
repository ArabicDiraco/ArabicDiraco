import type { RequestHandler } from './$types';
import { v1Ok } from '$lib/server/apiV1';
import { publicPlans } from '$lib/server/publicPlans';
import { spnStatus } from '$lib/server/supplier';

const GCC = new Set(['united arab emirates', 'saudi arabia', 'qatar', 'kuwait', 'bahrain', 'oman']);
const EUROPE = new Set([
  'united kingdom',
  'france',
  'germany',
  'netherlands',
  'spain',
  'italy',
  'switzerland',
  'austria',
  'belgium',
  'portugal',
  'greece',
  'sweden'
]);

export const GET: RequestHandler = async (event) => {
  const region = (event.url.searchParams.get('region') ?? '').trim().toLowerCase();
  let plans = await publicPlans();

  if (region) {
    plans = plans.filter((p) => {
      const list = (p.countries ?? []).map((c) => c.toLowerCase());
      const text = `${p.id} ${p.code} ${p.name}`.toLowerCase();
      if (region === 'uae') return text.includes('uae') || list.includes('united arab emirates') || p.coverage === 'global';
      if (region === 'saudi') return text.includes('saudi') || list.includes('saudi arabia') || p.coverage === 'global';
      if (region === 'gcc') return text.includes('gcc') || list.some((c) => GCC.has(c)) || p.coverage === 'global';
      if (region === 'europe') return text.includes('europe') || list.some((c) => EUROPE.has(c)) || p.coverage === 'global';
      if (region === 'global') return p.coverage === 'global';
      return true;
    });
  }

  return v1Ok(
    event,
    {
      count: plans.length,
      region: region || 'all',
      spn: spnStatus(),
      plans
    },
    200,
    { 'cache-control': 'public, max-age=30, stale-while-revalidate=300' }
  );
};
