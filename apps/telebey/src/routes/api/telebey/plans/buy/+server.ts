import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { mayRenew, renewal } from '$lib/server/business';
import { homeOfSim } from '$lib/server/homes';
import { lineToRenew } from '$lib/server/memberLines';
import { ownedBy } from '$lib/server/ownEmail';
import { checkRenewal } from '$lib/server/simFlow';
import { sorry } from '$lib/server/sorry';
import { createOrder, getPlan, listOrders } from '$lib/server/telebeyStore';

/** Orders another period, on the same or a different plan, or a top-up, for a line the member already has, or one of a company they run. */
export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.user) return json({ error: 'Sign in first.' }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { planId?: string; simId?: string };
  const line = await lineToRenew(String(body.simId ?? ''), locals.user);
  if (!line) return json({ error: 'That line isn’t on your account.' }, { status: 404 });
  const { sim, pays } = line;
  if (sim.status !== 'active') return json({ error: 'Only a line that is switched on can be renewed.' }, { status: 409 });
  if (!pays) return json({ error: 'Your company pays for this line. Ask them for more data.' }, { status: 409 });
  const plan = await getPlan(String(body.planId ?? ''));
  if (!plan?.isActive) return json({ error: 'That plan is no longer sold.' }, { status: 404 });

  try {
    mayRenew(sim, plan, !!(await homeOfSim(sim.id)));
    await checkRenewal(plan, sim);
  } catch (err) {
    return sorry(err, 'That didn’t work. Try again.', 409);
  }
  // Asking again for what is still unpaid shows that order, not a second one.
  const unpaid = (await listOrders(ownedBy(locals.user))).find(
    (o) => o.status === 'processing' && o.items[0]?.renewSimId === sim.id && o.items[0].id === plan.id && o.totalCents === plan.priceCents
  );
  if (unpaid) return json({ order: unpaid });

  const order = await createOrder(
    {
      userId: locals.user.id,
      userEmail: locals.user.email,
      userName: locals.user.displayName,
      items: [renewal(sim, plan)],
      status: 'processing',
      businessId: sim.businessId
    },
    locals.user.email
  );
  return json({ order }, { status: 201 });
};
