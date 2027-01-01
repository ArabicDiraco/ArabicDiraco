import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { firewallState } from '$lib/server/firewall';
import { keepOut, letIn } from '$lib/server/shutOut';
import { sorry } from '$lib/server/sorry';

/** For Admin only: what was refused, and who can't come in. */
export const GET: RequestHandler = () => json(firewallState(), { headers: { 'cache-control': 'no-store' } });

export const POST: RequestHandler = async ({ request }) => {
  const body = (await request.json().catch(() => ({}))) as { action?: unknown; address?: unknown; hours?: unknown; why?: unknown };
  const address = String(body.address ?? '');
  try {
    if (body.action === 'open') await letIn(address);
    else if (body.action === 'shut') await keepOut(address, Number(body.hours) || 0, String(body.why ?? ''));
    else return json({ error: 'Say open or shut.' }, { status: 400 });
  } catch (err) {
    return sorry(err, 'That didn’t work.');
  }
  return json(firewallState());
};
