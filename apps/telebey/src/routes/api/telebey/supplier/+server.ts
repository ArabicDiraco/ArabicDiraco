import { json } from '@sveltejs/kit';
import { setTimeout as wait } from 'node:timers/promises';
import type { RequestHandler } from './$types';
import { trySoon } from '$lib/server/simFlow';
import { failedSteps, markHandled, suppliersInUse } from '$lib/server/supplier';
import { buyAgain } from '$lib/server/supplier/buy';
import { supplierOverview } from '$lib/server/supplier/overview';
import { setBuying } from '$lib/server/supplier/packages';
import { syncAll } from '$lib/server/sync';
import { logAudit } from '$lib/server/telebeyStore';

export const GET: RequestHandler = async () => json(await supplierOverview());

/**
 * - `sync` checks every line now. With many of them it goes on after the answer, and `syncing` says so.
 * - `handled` ticks off a failed step that somebody did by hand.
 * - `again` is for a step that got no clear answer. Somebody looked at the supplier and it wasn't bought, so it may be bought again.
 * - `choice` says who gets an order when more than one supplier has it: the cheapest, or always the first in line.
 */
export const POST: RequestHandler = async ({ request }) => {
  const { action, id, choice } = (await request.json().catch(() => ({}))) as { action?: string; id?: string; choice?: 'cheapest' | 'order' };
  if (action === 'handled' && id) await markHandled(id);
  else if (action === 'again' && id) {
    const step = (await failedSteps()).find((s) => s.id === id);
    if (!step?.ref) return json({ error: 'This step is already done.' }, { status: 409 });
    await buyAgain(step.ref);
    await logAudit('admin', 'BUY_AGAIN', step.ref, `${step.action}: it wasn’t bought the first time`);
    trySoon(0.02);
  } else if (action === 'choice' && choice) {
    await setBuying(choice);
    await logAudit('admin', 'UPDATE_SUPPLIER', 'choice', choice === 'cheapest' ? 'The cheapest gets the order' : 'The first in line gets the order');
  } else if (action === 'sync') {
    if (!(await suppliersInUse()).some((s) => s.supplier)) return json({ error: 'No supplier is connected.' }, { status: 409 });
    await Promise.race([syncAll().catch((err) => console.error('[sync]', err)), wait(20_000, undefined, { ref: false })]);
  } else return json({ error: 'Unknown action.' }, { status: 400 });
  return json(await supplierOverview());
};
