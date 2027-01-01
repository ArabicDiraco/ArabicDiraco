import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { memberLines } from '$lib/server/memberLines';
import { importSims } from '$lib/server/simFlow';
import { forAdmin, listSims } from '$lib/server/telebeyStore';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async ({ locals }) => {
  if (locals.admin) return json({ items: (await listSims()).map(forAdmin) });
  if (!locals.user) {
    return json({ error: 'Sign in to view your SIM cards.' }, { status: 401 });
  }
  const items = await memberLines(locals.user);
  return json({ items }, { headers: { 'cache-control': 'private, no-store' } });
};

/** Imports the supplier's list of SIMs into stock (admin only, see adminAccess.ts). */
export const POST: RequestHandler = async ({ request }) => {
  try {
    const body = await request.json();
    return json(await importSims(String(body.csv ?? ''), body.simType === 'esim' ? 'esim' : 'physical', 'admin'), { status: 201 });
  } catch (err) {
    return sorry(err, 'Could not import the SIMs.');
  }
};
