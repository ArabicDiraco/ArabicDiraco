import type { PageServerLoad } from './$types';
import { checkUserDiracoBankAccount, diracoPayUrl } from '$lib/server/diracoBank';
import { getRates } from '$lib/server/markets/currencies';

export const load: PageServerLoad = async ({ locals }) => {
  const [diracoBank, rates] = await Promise.all([
    checkUserDiracoBankAccount(locals.user).catch(() => ({ hasAccount: false })),
    getRates().catch(() => null)
  ]);
  return {
    diracoPayUrl: diracoPayUrl(),
    diracoBank,
    rates,
    signedIn: !!locals.user
  };
};
