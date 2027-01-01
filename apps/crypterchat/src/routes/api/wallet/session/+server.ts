import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
  endWalletSession,
  getWalletSessionUser,
  isValidEthAddress,
  startWalletSession
} from '$lib/server/walletSession';

export const GET: RequestHandler = async ({ cookies }) => {
  return json({ user: getWalletSessionUser(cookies) });
};

export const POST: RequestHandler = async ({ request, cookies }) => {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const address = typeof body?.address === 'string' ? body.address.trim() : '';
  const connector = body?.connector === 'injected' ? 'injected' : 'walletconnect';
  const chainId = typeof body?.chainId === 'number' ? body.chainId : undefined;

  if (!isValidEthAddress(address)) {
    return json({ error: 'Invalid Ethereum wallet address.' }, { status: 400 });
  }

  const user = startWalletSession(cookies, { address, connector, chainId });
  return json({ ok: true, user });
};

export const DELETE: RequestHandler = async ({ cookies }) => {
  endWalletSession(cookies);
  return json({ ok: true });
};
