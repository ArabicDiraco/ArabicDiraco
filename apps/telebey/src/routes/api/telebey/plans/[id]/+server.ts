import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { lookAgain } from '$lib/server/homenet';
import { trySoon } from '$lib/server/simFlow';
import { supplierName } from '$lib/server/supplier';
import { NOT_HERE, packagesOf } from '$lib/server/supplier/packages';
import { deletePlan, getPlan, updatePlan } from '$lib/server/telebeyStore';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async ({ params }) => {
  const item = await getPlan(params.id);
  if (!item) return json({ error: 'Plan not found.' }, { status: 404 });
  return json({ item });
};

export const PATCH: RequestHandler = async ({ params, request }) => {
  try {
    const body = await request.json();
    for (const [at, code] of Object.entries((body.supplierCodes ?? {}) as Record<string, string>)) {
      const list = code && code !== NOT_HERE ? await packagesOf(at) : [];
      if (list.length && !list.some((p) => p.code === code && !p.gone)) return json({ error: `${supplierName(at)} doesn’t sell ${code}.` }, { status: 400 });
    }
    const item = await updatePlan(params.id, body, 'admin');
    if (!item) return json({ error: 'Plan not found.' }, { status: 404 });
    if (item.kind === 'homenet') await lookAgain();
    // Somebody may be waiting for exactly this.
    if (body.supplierCodes || body.countries || body.priceCents !== undefined) trySoon(0.05);
    return json({ item });
  } catch (err) {
    return sorry(err, 'Could not update plan.');
  }
};

export const DELETE: RequestHandler = async ({ params }) => {
  const ok = await deletePlan(params.id, 'admin');
  if (!ok) return json({ error: 'Plan not found.' }, { status: 404 });
  return json({ deleted: true });
};
