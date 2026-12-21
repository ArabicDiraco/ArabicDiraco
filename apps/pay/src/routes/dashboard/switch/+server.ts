import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bank, CUSTOMER_COOKIE } from '$lib/server/bank';
import { secureCookies } from '$lib/server/centralAuth';

/** The Personal / Business switch: remembers which of the payer's customers the dashboard shows. */
export const POST: RequestHandler = async ({ request, locals, cookies }) => {
  if (!locals.user) redirect(303, '/login?redirectTo=/dashboard');
  const reference = String((await request.formData()).get('customer') ?? '');
  const mine = (await bank.memberships(locals.user).catch(() => [])).some((m) => m.reference === reference && m.status !== 'closed');
  if (mine) cookies.set(CUSTOMER_COOKIE, reference, { path: '/', httpOnly: true, sameSite: 'lax', secure: secureCookies(), maxAge: 60 * 60 * 24 * 365 });
  redirect(303, '/dashboard');
};
