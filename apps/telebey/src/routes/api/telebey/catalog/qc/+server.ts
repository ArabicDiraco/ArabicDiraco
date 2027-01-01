import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { approveAndPublishCatalogProduct, getQualityControlReport } from '$lib/server/catalog/store';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async () => {
  try {
    const qc = await getQualityControlReport();
    return json(qc, { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return sorry(err, 'Could not load quality control report.');
  }
};

export const POST: RequestHandler = async ({ request, locals }) => {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const ids = Array.isArray(body.productIds) ? body.productIds.map(String).filter(Boolean) : [];
    const publishToShop = Boolean(body.publishToShop);
    const actor = locals.admin?.name || 'admin';
    if (ids.length === 0) return json({ error: 'productIds is required.' }, { status: 400 });

    const approved: string[] = [];
    const failed: Array<{ id: string; error: string }> = [];
    for (const id of ids) {
      try {
        await approveAndPublishCatalogProduct(id, { publishToShop, actor });
        approved.push(id);
      } catch (err) {
        failed.push({ id, error: err instanceof Error ? err.message : String(err) });
      }
    }
    const qc = await getQualityControlReport();
    return json({ approved, failed, qc });
  } catch (err) {
    return sorry(err, 'Could not approve products.');
  }
};
