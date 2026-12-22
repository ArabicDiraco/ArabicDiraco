import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { checkAdmin } from '$lib/server/adminAccess';
import { activateSim } from '$lib/server/telebeyStore';

export const POST: RequestHandler = async ({ request, locals }) => {
  const isAdmin = (await checkAdmin(request.headers.get('authorization'))) === 200;
  if (!isAdmin && !locals.user) {
    return json({ error: 'Sign in with AUTHENTIC first so Telebey can attach this eSIM to your account.' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const result = await activateSim(
      {
        iccid: String(body.iccid ?? ''),
        imsi: String(body.imsi ?? ''),
        msisdn: String(body.msisdn ?? ''),
        planId: body.planId ?? 'plan-starter',
        apn: body.apn ?? 'internet',
        userId: locals.user?.id ?? null,
        userEmail: locals.user?.email ?? String(body.userEmail ?? ''),
        userName: locals.user?.displayName ?? String(body.userName ?? '')
      },
      isAdmin ? 'admin' : locals.user!.email
    );
    return json(result, { status: 201 });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Activation failed.' }, { status: 400 });
  }
};
