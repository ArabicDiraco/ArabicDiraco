import type { Actions, PageServerLoad } from './$types';
import { TOPICS, questions } from '$lib/support/questions';
import { apiConfigured } from '$lib/server/api';
import { takeMessage } from '$lib/server/inbox';
import { canLogIn } from '$lib/server/loginWays';
import { stocksAvailable } from '$lib/server/markets/stocks';
import { siteStatus } from '$lib/server/status';

export const load: PageServerLoad = async ({ locals, url }) => {
  const about = url.searchParams.get('about') ?? '';
  const from = url.searchParams.get('from') ?? '';
  return {
    questions: questions({ canLogIn: canLogIn(), hasStocks: stocksAvailable(), hasNewsroom: apiConfigured() }),
    about: TOPICS.some((t) => t.key === about) ? about : '',
    /** The page someone came from with a problem; only an address on this website. */
    from: /^\/(?!\/)/.test(from) ? from.slice(0, 200) : '',
    status: siteStatus(locals).catch(() => null)
  };
};

export const actions: Actions = {
  default: (event) => takeMessage(event, 'support', { details: ['about', 'page'] })
};
