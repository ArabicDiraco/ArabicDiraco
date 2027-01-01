import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { visitor } from '$lib/server/limit';
import { checkCode, emailState, sendCode } from '$lib/server/ownEmail';
import { nowSure } from '$lib/server/sessions';
import { sorry } from '$lib/server/sorry';

const headers = { 'cache-control': 'no-store' };

/** Whether the member's email address is confirmed. */
export const GET: RequestHandler = async ({ locals }) =>
  locals.user ? json(emailState(locals.user), { headers }) : json({ error: 'Sign in first.' }, { status: 401, headers });

/** `{ action: 'send' }` mails a code, `{ action: 'check', code }` confirms the address with it. */
export const POST: RequestHandler = async (event) => {
  const { request, locals } = event;
  const user = locals.user;
  if (!user) return json({ error: 'Sign in first.' }, { status: 401, headers });
  const body = (await request.json().catch(() => null)) as { action?: unknown; code?: unknown } | null;
  try {
    if (body?.action === 'send') {
      await sendCode(user, locals.lang);
      return json({ sent: true }, { headers });
    }
    if (body?.action === 'check') {
      await checkCode(user, String(body.code ?? ''), visitor(event).ip);
      nowSure(user.id, user.email);
      return json({ ...emailState({ ...user, sure: true }) }, { headers });
    }
  } catch (err) {
    return sorry(err, 'That didn’t work. Try again.', 400, headers);
  }
  return json({ error: 'We don’t know that button. Reload the page.' }, { status: 400, headers });
};
