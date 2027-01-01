import { redirect, type RequestHandler } from '@sveltejs/kit';
import { AUTHENTIC_PENDING_COOKIE, clearPendingCookie, deletePendingLogin } from '$lib/server/authenticAuth';
import { endHere } from '$lib/server/sessions';

export const POST: RequestHandler = async (event) => {
  const { cookies } = event;
  const nonce = cookies.get(AUTHENTIC_PENDING_COOKIE);
  if (nonce) deletePendingLogin(nonce);
  clearPendingCookie(cookies);
  await endHere(event);
  redirect(303, '/');
};
