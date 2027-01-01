import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { decideByHand, homenetForAdmin, removeArea, sameArea, saveArea } from '$lib/server/homenet';
import { saveRules } from '$lib/server/rules';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async () => json(await homenetForAdmin(), { headers: { 'cache-control': 'no-store' } });

interface Ask {
  action?: string; id?: string; country?: string; city?: string; name?: string; status?: string; homesMax?: number | null; area?: string; areaId?: string; homesPerAccount?: number; holdDays?: number;
}

export const POST: RequestHandler = async ({ request }) => {
  try {
    const body = (await request.json()) as Ask;
    const id = String(body.id ?? '');
    if (body.action === 'area') await saveArea(body, 'admin');
    else if (body.action === 'remove-area') await removeArea(id, 'admin');
    else if (body.action === 'same') await sameArea(body, String(body.areaId ?? ''), 'admin');
    else if (body.action === 'approve' || body.action === 'refuse') await decideByHand(id, body.action === 'approve', 'admin');
    else if (body.action === 'rules') await saveRules({ homesPerAccount: body.homesPerAccount, holdDays: body.holdDays }, 'admin');
    else return json({ error: 'Unknown action.' }, { status: 400 });
    return json(await homenetForAdmin());
  } catch (err) {
    return sorry(err, 'That didn’t work. Try again.', 409);
  }
};
