import { json } from '@sveltejs/kit';
import { renderSVG } from 'uqr';
import type { RequestHandler } from './$types';
import { bodyOf, cloudUser, no, problem, SIGN_IN, text } from '$lib/server/cloudDoor';
import { createWirelessSession, listWirelessSessions, revokeWirelessSession } from '$lib/server/cloudDropbox';

const qr = (url: string) => renderSVG(url, { border: 2, ecc: 'M' });

export const GET: RequestHandler = async (event) => {
  const who = await cloudUser(event);
  if (!who) return no(SIGN_IN, 401);
  const sessions = await listWirelessSessions(who.user);
  return json({ sessions: sessions.map((s) => ({ ...s, dropUrl: s.url, qrSvg: qr(s.url) })) }, { headers: { 'cache-control': 'no-store' } });
};

export const POST: RequestHandler = async (event) => {
  const who = await cloudUser(event);
  if (!who) return no(SIGN_IN, 401);
  const body = await bodyOf(event);
  try {
    const session = await createWirelessSession(who.user, { folderHash: text(body.folderHash), label: text(body.label), expiresMinutes: Number(body.expiresMinutes ?? 30) });
    return json({ session, dropUrl: session.url, qrSvg: qr(session.url) }, { status: 201 });
  } catch (err) {
    return problem(err);
  }
};

export const DELETE: RequestHandler = async (event) => {
  const who = await cloudUser(event);
  if (!who) return no(SIGN_IN, 401);
  await revokeWirelessSession(who.user, event.url.searchParams.get('id') ?? '');
  return json({ ok: true });
};
