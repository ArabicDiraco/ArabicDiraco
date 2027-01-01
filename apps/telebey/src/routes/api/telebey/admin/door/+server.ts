import { json, type RequestEvent, type RequestHandler } from '@sveltejs/kit';
import {
  askPasskey, checkPass, DoorError, doorState, enterWithNumbers, enterWithPasskey, enterWithRecovery, finishApp, finishPasskey, leave, newRecovery,
  removeFactor, startApp, startPasskey, type From
} from '$lib/server/adminDoor';
import { readFrom } from '$lib/server/adminLink';

/**
 * The second step of somebody who is signed in to Admin with a password. Admin's own server asks this and keeps the pass that comes
 * back in a cookie that pages can't read.
 */

const NO_STORE = { 'cache-control': 'no-store' };
const asked = (event: RequestEvent) => ({ who: event.locals.staff!, pass: event.request.headers.get('x-telebey-pass'), from: readFrom(event) as From });

export const GET: RequestHandler = async (event) => {
  const { who, pass, from } = asked(event);
  return json(await doorState(who, pass, from), { headers: NO_STORE });
};

const text = (value: unknown, most = 200): string => (typeof value === 'string' ? value.slice(0, most) : '');

export const POST: RequestHandler = async (event) => {
  const { who, pass, from } = asked(event);
  const b = (await event.request.json().catch(() => ({}))) as Record<string, any>;
  const ticket = text(b.ticket);
  const onlyFresh = async () => {
    if ((await checkPass(who, pass, from)) !== 'fresh') throw new DoorError('Do the second step again for this.', 401, 'CONFIRM');
  };
  try {
    switch (b.action) {
      case 'ask-passkey': return json(await askPasskey(who), { headers: NO_STORE });
      case 'passkey': return json({ pass: await enterWithPasskey(who, ticket, b.answer, from) }, { headers: NO_STORE });
      case 'numbers': return json({ pass: await enterWithNumbers(who, text(b.code, 20), from) }, { headers: NO_STORE });
      case 'recovery': return json({ pass: await enterWithRecovery(who, text(b.code, 40), from) }, { headers: NO_STORE });
      case 'start-app': return json(await startApp(who, text(b.setup, 60), pass, from), { headers: NO_STORE });
      case 'finish-app': return json(await finishApp(who, ticket, text(b.code, 20), text(b.name), from), { headers: NO_STORE });
      case 'start-passkey': return json(await startPasskey(who, text(b.setup, 60), pass, from), { headers: NO_STORE });
      case 'finish-passkey': return json(await finishPasskey(who, ticket, b.answer, text(b.name), from), { headers: NO_STORE });
      case 'new-recovery': await onlyFresh(); return json({ recovery: await newRecovery(who) }, { headers: NO_STORE });
      case 'remove': await onlyFresh(); await removeFactor(who, text(b.id, 2000), from); return json({ ok: true }, { headers: NO_STORE });
      case 'leave': await leave(who, pass, from); return json({ ok: true }, { headers: NO_STORE });
      default: return json({ error: 'We don’t know that button. Reload the page.' }, { status: 400 });
    }
  } catch (err) {
    if (err instanceof DoorError) return json({ error: err.message, code: err.code || undefined }, { status: err.status, headers: NO_STORE });
    console.error('[admin]', err);
    return json({ error: 'That didn’t work. Try again.' }, { status: 500 });
  }
};
