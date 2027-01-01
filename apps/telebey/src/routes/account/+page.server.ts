import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { buildCustomerEsimExperience } from '$lib/server/customer/esimJourney';
import { getCustomerSuperAppSnapshot } from '$lib/server/customer/superAppHub';
import { memberLines } from '$lib/server/memberLines';
import { ownedBy } from '$lib/server/ownEmail';
import { listOrders } from '$lib/server/telebeyStore';
import { supplier } from '$lib/server/supplier';
import { syncMinutes } from '$lib/server/sync';
import { usageHistory } from '$lib/server/usage';
import { getUserProfile } from '$lib/server/telebeySiteStore';

export const load: PageServerLoad = async ({ locals, url }) => {
  if (!locals.user) {
    redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
  }
  const [sims, orders, profile, superApp, esimJourney] = await Promise.all([
    memberLines(locals.user),
    listOrders(ownedBy(locals.user)),
    getUserProfile(locals.user),
    getCustomerSuperAppSnapshot(locals.user, {
      marketCode: url.searchParams.get('market') || 'SA',
      lang: locals.lang === 'ar' ? 'ar' : 'en',
      clientPlatform: 'web'
    }),
    buildCustomerEsimExperience(locals.user)
  ]);
  return {
    sims,
    orders,
    profile,
    superApp,
    esimJourney,
    history: await usageHistory(sims.map((s) => s.id)),
    everyMinutes: supplier() ? syncMinutes() : null
  };
};
