import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
  approveAndPublishCatalogProduct,
  archiveCatalogProduct,
  getCatalogProductDetail,
  updateCatalogProductDetails
} from '$lib/server/catalog/store';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async ({ params }) => {
  try {
    const detail = await getCatalogProductDetail(params.id);
    if (!detail) return json({ error: 'Catalog product not found.' }, { status: 404 });
    return json(detail, { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return sorry(err, 'Could not load catalog product details.');
  }
};

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const actor = locals.admin?.name || 'admin';
    const action = String(body.action ?? 'update');

    if (action === 'archive') {
      const archived = await archiveCatalogProduct(params.id, actor);
      return json({ item: archived });
    }

    if (action === 'approve' || action === 'publish') {
      const detail = await approveAndPublishCatalogProduct(params.id, {
        publishToShop: action === 'publish' || Boolean(body.publishToShop),
        retailPriceCents: body.retailPriceCents !== undefined ? Number(body.retailPriceCents) : undefined,
        stock: body.stockQuantity !== undefined ? Number(body.stockQuantity) : undefined,
        actor
      });
      return json(detail);
    }

    const detail = await updateCatalogProductDetails(params.id, {
      name: body.name !== undefined ? String(body.name) : undefined,
      model: body.model !== undefined ? String(body.model) : undefined,
      productFamily: body.productFamily !== undefined ? String(body.productFamily) : undefined,
      categorySlug: body.categorySlug !== undefined ? String(body.categorySlug) : undefined,
      mpn: body.mpn !== undefined ? String(body.mpn) : undefined,
      gtin13: body.gtin13 !== undefined ? String(body.gtin13) : undefined,
      shortDescription: body.shortDescription !== undefined ? String(body.shortDescription) : undefined,
      fullDescription: body.fullDescription !== undefined ? String(body.fullDescription) : undefined,
      status: body.status as 'draft' | 'pending_review' | 'approved' | 'published' | 'archived' | undefined,
      costPriceCents: body.costPriceCents !== undefined ? Number(body.costPriceCents) : undefined,
      retailPriceCents: body.retailPriceCents !== undefined ? Number(body.retailPriceCents) : undefined,
      salePriceCents: body.salePriceCents === null ? null : body.salePriceCents !== undefined ? Number(body.salePriceCents) : undefined,
      stockQuantity: body.stockQuantity !== undefined ? Number(body.stockQuantity) : undefined,
      warrantyMonths: body.warrantyMonths === null ? null : body.warrantyMonths !== undefined ? Number(body.warrantyMonths) : undefined,
      actor
    });
    return json(detail);
  } catch (err) {
    return sorry(err, 'Could not update catalog product.');
  }
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
  try {
    const actor = locals.admin?.name || 'admin';
    const archived = await archiveCatalogProduct(params.id, actor);
    return json({ item: archived, message: 'Product archived safely without destroying historical records.' });
  } catch (err) {
    return sorry(err, 'Could not archive catalog product.');
  }
};
