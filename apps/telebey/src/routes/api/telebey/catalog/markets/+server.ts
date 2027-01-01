import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GLOBAL_MARKETS, SUPPORTED_LANGUAGES } from '$lib/server/catalog/categories';
import { getCatalogProductDetail, updateCatalogMarket, upsertCatalogTranslation } from '$lib/server/catalog/store';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async ({ url }) => {
  try {
    const productId = url.searchParams.get('productId');
    if (productId) {
      const detail = await getCatalogProductDetail(productId);
      if (!detail) return json({ error: 'Product not found.' }, { status: 404 });
      return json({
        markets: GLOBAL_MARKETS,
        languages: SUPPORTED_LANGUAGES,
        productMarkets: detail.markets,
        translations: detail.translations
      });
    }
    return json({ markets: GLOBAL_MARKETS, languages: SUPPORTED_LANGUAGES });
  } catch (err) {
    return sorry(err, 'Could not load global market configuration.');
  }
};

export const PUT: RequestHandler = async ({ request, locals }) => {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const kind = String(body.kind ?? 'market');
    const productId = String(body.productId ?? '').trim();
    if (!productId) return json({ error: 'productId is required.' }, { status: 400 });

    if (kind === 'translation') {
      const detail = await upsertCatalogTranslation({
        productId,
        language: String(body.language ?? 'en'),
        title: String(body.title ?? ''),
        shortDescription: String(body.shortDescription ?? ''),
        fullDescription: String(body.fullDescription ?? ''),
        seoTitle: body.seoTitle ? String(body.seoTitle) : undefined,
        seoDescription: body.seoDescription ? String(body.seoDescription) : undefined
      });
      return json(detail);
    }

    const detail = await updateCatalogMarket({
      productId,
      countryCode: String(body.countryCode ?? ''),
      currency: body.currency ? String(body.currency) : undefined,
      retailPriceMinor: body.retailPriceMinor !== undefined ? Number(body.retailPriceMinor) : undefined,
      salePriceMinor: body.salePriceMinor === null ? null : body.salePriceMinor !== undefined ? Number(body.salePriceMinor) : undefined,
      vatPct: body.vatPct !== undefined ? Number(body.vatPct) : undefined,
      stockQuantity: body.stockQuantity !== undefined ? Number(body.stockQuantity) : undefined,
      isAvailable: body.isAvailable !== undefined ? Boolean(body.isAvailable) : undefined,
      approvedForSale: body.approvedForSale !== undefined ? Boolean(body.approvedForSale) : undefined,
      shippingNotes: body.shippingNotes !== undefined ? String(body.shippingNotes) : undefined,
      restrictions: body.restrictions !== undefined ? String(body.restrictions) : undefined,
      warrantyTerms: body.warrantyTerms !== undefined ? String(body.warrantyTerms) : undefined,
      actor: locals.admin?.name || 'admin'
    });
    return json(detail);
  } catch (err) {
    return sorry(err, 'Could not update market or translation.');
  }
};
