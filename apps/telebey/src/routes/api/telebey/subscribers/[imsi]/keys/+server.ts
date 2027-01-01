import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { logAudit, simKeys } from '$lib/server/telebeyStore';
import { sorry } from '$lib/server/sorry';

/** K and OPc, for whoever puts the line in the core. Asks for the second step again, and the log says who saw them. */
export const POST: RequestHandler = async ({ params }) => {
  try {
    const keys = await simKeys(params.imsi);
    if (!keys) return json({ error: 'Subscriber not found.' }, { status: 404 });
    await logAudit('admin', 'SHOW_SIM_KEYS', params.imsi, `Looked at the secret keys of IMSI=${params.imsi}`);
    return json(keys, { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return sorry(err, 'These keys don’t open.', 409);
  }
};
