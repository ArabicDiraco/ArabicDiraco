import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
  auditCatalogEnrichmentGaps,
  enrichAllCatalogProducts,
  enrichSingleCatalogProduct
} from '$lib/server/catalog/enricher';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async () => {
  try {
    const gaps = await auditCatalogEnrichmentGaps();
    return json({
      total: gaps.length,
      needingAttention: gaps.filter((g) => g.gaps.length > 0).length,
      items: gaps
    });
  } catch (err) {
    return sorry(err, 'Could not audit catalog enrichment gaps.');
  }
};

export const POST: RequestHandler = async ({ request, locals }) => {
  try {
    const body = (await request.json()) as { action?: string; productId?: string; maxImages?: number; limit?: number };
    const action = String(body.action || 'enrich_one');
    const actor = locals.admin?.name || 'admin';

    if (action === 'enrich_all') {
      const report = await enrichAllCatalogProducts({
        actor,
        maxImages: body.maxImages ? Number(body.maxImages) : 6,
        limit: body.limit ? Number(body.limit) : 100
      });
      return json({ report });
    }

    const productId = String(body.productId || '').trim();
    if (!productId) return json({ error: 'productId is required.' }, { status: 400 });
    const result = await enrichSingleCatalogProduct(productId, {
      actor,
      maxImages: body.maxImages ? Number(body.maxImages) : 8
    });
    return json({ result });
  } catch (err) {
    return sorry(err, 'Product enrichment failed.');
  }
};
