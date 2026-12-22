import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { checkAdmin } from '$lib/server/adminAccess';
import { activateSim, listSims } from '$lib/server/telebeyStore';

export const GET: RequestHandler = async ({ request, locals }) => {
  const isAdmin = (await checkAdmin(request.headers.get('authorization'))) === 200;
  if (isAdmin) {
    const items = await listSims();
    return json({ items });
  }
  if (!locals.user) {
    return json({ error: 'Sign in to view your SIM cards.' }, { status: 401 });
  }
  const items = await listSims({ userId: locals.user.id, userEmail: locals.user.email });
  return json({ items });
};

export const POST: RequestHandler = async ({ request }) => {
  try {
    const body = await request.json();
    const result = await activateSim(
      {
        iccid: String(body.iccid ?? ''),
        imsi: String(body.imsi ?? ''),
        msisdn: String(body.msisdn ?? ''),
        planId: body.planId ?? null,
        apn: body.apn ?? 'internet',
        userEmail: String(body.userEmail ?? ''),
        userName: String(body.userName ?? '')
      },
      'admin'
    );
    return json(result, { status: 201 });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not provision SIM.' }, { status: 400 });
  }
};
