import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { businessesForAdmin, manageBusiness } from '$lib/server/business';
import { saveRules } from '$lib/server/rules';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async () => json(await businessesForAdmin(), { headers: { 'cache-control': 'no-store' } });

export const POST: RequestHandler = async ({ request }) => {
  try {
    const body = (await request.json()) as { action?: string; id?: string; maxByHand?: number | null; note?: string; email?: string; businessLines?: number; businessLinesFree?: number };
    if (body.action === 'rules') await saveRules({ businessLines: body.businessLines, businessLinesFree: body.businessLinesFree }, 'admin');
    else await manageBusiness(String(body.id ?? ''), body, 'admin');
    return json(await businessesForAdmin());
  } catch (err) {
    return sorry(err, 'That didn’t work. Try again.', 409);
  }
};
