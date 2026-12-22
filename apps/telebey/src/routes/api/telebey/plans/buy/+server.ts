import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { checkAdmin } from '$lib/server/adminAccess';
import { createOrder, getPlan, getSim, updateSim } from '$lib/server/telebeyStore';

export const POST: RequestHandler = async ({ request, locals }) => {
  const isAdmin = (await checkAdmin(request.headers.get('authorization'))) === 200;
  if (!isAdmin && !locals.user) {
    return json({ error: 'Sign in with AUTHENTIC first.' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { planId?: string; simId?: string };
    if (!body.planId) return json({ error: 'planId is required.' }, { status: 400 });

    const plan = await getPlan(body.planId);
    if (!plan) return json({ error: 'Plan not found.' }, { status: 404 });

    let sim = null;
    if (body.simId) {
      const target = await getSim(body.simId);
      if (!target) return json({ error: 'SIM not found.' }, { status: 404 });
      if (!isAdmin && target.userId && locals.user && target.userId !== locals.user.id) {
        return json({ error: 'Forbidden.' }, { status: 403 });
      }
      sim = await updateSim(target.id, { planId: plan.id }, isAdmin ? 'admin' : locals.user!.email);
    }

    const order = await createOrder(
      {
        userId: locals.user?.id ?? null,
        userEmail: locals.user?.email ?? 'admin@telebey.com',
        userName: locals.user?.displayName ?? 'Admin',
        items: [
          {
            id: plan.id,
            productName: plan.name,
            variantName: `${plan.dataLabel} / ${plan.validityDays}d`,
            unitPrice: plan.priceCents,
            quantity: 1
          }
        ]
      },
      isAdmin ? 'admin' : locals.user!.email
    );

    return json({ order, sim, plan });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Could not purchase plan.' }, { status: 400 });
  }
};
