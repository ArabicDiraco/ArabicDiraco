import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appUser, privateHeaders, redeemAppCode } from '$lib/server/appLogin';

/** Trades the code from /app-login and the app's own secret for a token. */
export const POST: RequestHandler = async ({ request }) => {
  const body = await request.json().catch(() => null);
  const session = redeemAppCode(body?.code, body?.verifier);
  if (!session) return json({ error: 'This login has expired. Try again.' }, { status: 400, headers: privateHeaders });
  return json({ token: session.token, user: appUser(session.user) }, { headers: privateHeaders });
};
