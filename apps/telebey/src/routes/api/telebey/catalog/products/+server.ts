import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { searchCatalogProducts, upsertCanonicalProduct } from '$lib/server/catalog/store';
import { sorry } from '$lib/server/sorry';

export const GET: RequestHandler = async ({ url }) => {
  try {
    const items = await searchCatalogProducts({
      q: url.searchParams.get('q') ?? undefined,
      category: url.searchParams.get('category') ?? undefined,
      department: url.searchParams.get('department') ?? undefined,
      brand: url.searchParams.get('brand') ?? undefined,
      status: url.searchParams.get('status') ?? undefined,
      storage: url.searchParams.get('storage') ?? undefined,
      color: url.searchParams.get('color') ?? undefined,
      country: url.searchParams.get('country') ?? undefined,
      minPriceCents: url.searchParams.get('minPriceCents') ? Number(url.searchParams.get('minPriceCents')) : undefined,
      maxPriceCents: url.searchParams.get('maxPriceCents') ? Number(url.searchParams.get('maxPriceCents')) : undefined,
      inStockOnly: url.searchParams.get('inStockOnly') === '1' || url.searchParams.get('inStockOnly') === 'true',
      gtinVerifiedOnly: url.searchParams.get('gtinVerifiedOnly') === '1' || url.searchParams.get('gtinVerifiedOnly') === 'true',
      limit: url.searchParams.get('limit') ? Number(url.searchParams.get('limit')) : 200
    });
    return json({ items, total: items.length }, { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    return sorry(err, 'Could not search catalog products.');
  }
};

export const POST: RequestHandler = async ({ request }) => {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const brand = String(body.brandName ?? body.brand ?? '').trim();
    const name = String(body.name ?? '').trim();
    if (!brand || !name) {
      return json({ error: 'Brand name and product name are required.' }, { status: 400 });
    }
    const result = await upsertCanonicalProduct({
      sourceId: 'manual',
      sourceProductId: `manual-${Date.now()}`,
      brand,
      manufacturer: String(body.manufacturer ?? brand).trim(),
      name,
      model: String(body.model ?? name).trim(),
      productFamily: String(body.productFamily ?? '').trim(),
      categoryHint: body.categorySlug ? String(body.categorySlug) : undefined,
      mpn: String(body.mpn ?? '').trim(),
      gtins: Array.isArray(body.gtins) ? body.gtins.map(String) : [],
      shortDescription: String(body.shortDescription ?? '').trim(),
      fullDescription: String(body.fullDescription ?? '').trim(),
      color: String(body.color ?? '').trim() || undefined,
      storage: String(body.storage ?? '').trim() || undefined,
      ram: String(body.ram ?? '').trim() || undefined,
      costPriceCents: Number(body.costPriceCents ?? 0) || 0,
      retailPriceCents: Number(body.retailPriceCents ?? 0) || 0,
      salePriceCents: body.salePriceCents === null || body.salePriceCents === undefined ? null : Number(body.salePriceCents),
      stockQuantity: Number(body.stockQuantity ?? 0) || 0,
      warranty: body.warrantyMonths ? `${body.warrantyMonths} months` : undefined,
      images: body.imageUrl
        ? [
            {
              sourceUrl: String(body.imageUrl),
              angle: 'front',
              isMain: true,
              licenseStatus: 'pending_review',
              licenseText: 'Manually registered by Telebey Admin'
            }
          ]
        : [],
      downloadImages: Boolean(body.imageUrl)
    });
    return json({ result: { ...result, primarySku: result.sku } }, { status: 201 });
  } catch (err) {
    return sorry(err, 'Could not create catalog product.');
  }
};
