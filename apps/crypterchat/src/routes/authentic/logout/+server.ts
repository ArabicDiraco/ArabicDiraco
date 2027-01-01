import { redirect, type RequestHandler } from '@sveltejs/kit';
import { endAuthenticSession } from '$lib/server/authenticSession';
import { endWalletSession } from '$lib/server/walletSession';

export const POST: RequestHandler = async ({ cookies }) => {
  endAuthenticSession(cookies);
  endWalletSession(cookies);
  redirect(303, '/');
};
