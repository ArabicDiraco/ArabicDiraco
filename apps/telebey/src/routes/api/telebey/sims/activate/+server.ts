import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { forOwner } from '$lib/server/memberLines';
import { requestActivation } from '$lib/server/simFlow';
import { notifyEsimActivationFailed } from '$lib/server/slack/client';
import { isForVisitors, sorry } from '$lib/server/sorry';

export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.user) return json({ error: 'Sign in first, so we know whose line this is.' }, { status: 401 });
  try {
    return json({ sim: forOwner(await requestActivation(await request.json(), locals.user)) });
  } catch (err) {
    // A wrong number is between us and the customer. The team hears it when something broke.
    if (!isForVisitors(err)) void notifyEsimActivationFailed({ error: err instanceof Error ? err.message : String(err) }).catch((e) => console.error('[slack]', e));
    return sorry(err, 'Activation failed.');
  }
};
