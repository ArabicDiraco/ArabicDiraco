import type { PageServerLoad } from './$types';
import { checkUserDiracoBankAccount, diracoPayUrl } from '$lib/server/diracoBank';

export const load: PageServerLoad = async ({ locals }) => {
  const diracoBank = await checkUserDiracoBankAccount(locals.user).catch(() => ({ hasAccount: false }));
  return {
    diracoPayUrl: diracoPayUrl(),
    diracoBank,
    signedIn: !!locals.user
  };
};
