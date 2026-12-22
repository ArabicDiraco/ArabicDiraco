import { redirect, type RequestHandler } from '@sveltejs/kit';
import { AUTHENTIC_PENDING_COOKIE, clearPendingCookie, deletePendingLogin } from '$lib/server/authenticAuth';
import { endAuthenticSession } from '$lib/server/authenticSession';

export const POST: RequestHandler = async ({ cookies }) => {
  const nonce = cookies.get(AUTHENTIC_PENDING_COOKIE);
  if (nonce) deletePendingLogin(nonce);
  clearPendingCookie(cookies);
  endAuthenticSession(cookies);
  redirect(303, '/');
};
