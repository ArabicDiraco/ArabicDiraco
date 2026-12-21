import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { confirm, readDraft, TEST_MODE } from '$lib/server/store';

/** Step 2: the payer checks the details and confirms. Without details, back to step 1. */
export const load: PageServerLoad = async ({ cookies, setHeaders }) => {
  const details = readDraft(cookies);
  if (!details) redirect(303, '/pay');
  setHeaders({ 'cache-control': 'no-store' });
  return { details, testMode: TEST_MODE };
};

export const actions: Actions = {
  default: async ({ cookies, locals }) => {
    const details = readDraft(cookies);
    if (!details) redirect(303, '/pay');
    const receipt = await confirm(cookies, details, locals.user);
    redirect(303, `/payments/${receipt.id}?new=1`);
  }
};
