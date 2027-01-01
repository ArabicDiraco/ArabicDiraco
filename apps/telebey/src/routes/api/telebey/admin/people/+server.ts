import { json, type RequestHandler } from '@sveltejs/kit';
import { endOthers, invite, listPeople, resetPerson } from '$lib/server/adminDoor';
import { readFrom } from '$lib/server/adminLink';

const NO_STORE = { 'cache-control': 'no-store' };

/** Every administrator who came in here, how they protect themselves, and where they are in right now. */
export const GET: RequestHandler = async ({ request }) => json(await listPeople(request.headers.get('x-telebey-pass')), { headers: NO_STORE });

export const POST: RequestHandler = async (event) => {
  const who = event.locals.admin!;
  const from = readFrom(event);
  const body = (await event.request.json().catch(() => ({}))) as { action?: string; admin?: string; pass?: string };
  const admin = String(body.admin ?? '');
  switch (body.action) {
    case 'invite': return json(await invite(who, from), { headers: NO_STORE });
    case 'end': return json({ ended: await endOthers(who, admin, String(body.pass ?? ''), from) });
    case 'reset':
      if (admin === who.id) return json({ error: 'You can’t do this to yourself. Ask another administrator.' }, { status: 400 });
      return (await resetPerson(who.name, admin, from.address)) ? json({ ok: true }) : json({ error: 'We don’t know that administrator.' }, { status: 404 });
    default: return json({ error: 'We don’t know that button. Reload the page.' }, { status: 400 });
  }
};
