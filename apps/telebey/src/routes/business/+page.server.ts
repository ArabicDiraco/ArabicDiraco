import type { PageServerLoad } from './$types';
import { businessesOf, knowsDomains } from '$lib/server/business';
import { mailOn } from '$lib/server/mail';
import { sellsIn } from '$lib/server/open';
import { publicPlans } from '$lib/server/publicPlans';
import { getRules } from '$lib/server/rules';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
  if (locals.user) setHeaders({ 'cache-control': 'private, no-store' });
  const [plans, rules, mine] = await Promise.all([publicPlans(), getRules(), locals.user ? businessesOf(locals.user) : []]);
  return {
    plans,
    /** Lines a company gets by itself, with an address of its own domain and with a free one. Null when we can't tell them apart. */
    lines: { own: knowsDomains() ? rules.businessLines : null, free: rules.businessLinesFree },
    codes: mailOn(),
    countries: sellsIn() ?? ['AE'],
    companies: mine.filter((b) => b.role !== 'member').map((b) => ({ id: b.business.id, name: b.business.name, state: b.business.state }))
  };
};
