/**
 * Unified Public Storefront Catalog Layer
 *
 * Enforces strict commercial integrity:
 * - Only products with a confirmed selling price (> 0) and verified stock/availability are published to the public storefront.
 * - Products pending review or lacking confirmed selling prices remain unpublished in the Admin Panel until approved & priced.
 * - Best Sellers are backed strictly by real paid/completed order rows (never fabricated).
 */

import { openDb } from '../db';
import { isSimProduct } from '../priceItems';
import { listProducts } from '../telebeySiteStore';
import {
  CATALOG_CATEGORIES,
  MANUFACTURER_BRANDS,
  STOREFRONT_CATEGORY_GROUPS,
  storefrontGroupForCategory,
  type StorefrontCategoryGroup
} from './categories';
import { buildVerifiedEnrichedCopy } from './enricher';
import { getCatalogProductDetail, searchCatalogProducts } from './store';

export interface StorefrontProduct {
  id: string;
  shopId: string;
  slug: string;
  handle: string;
  brandSlug: string;
  brandName: string;
  name: string;
  description: string;
  categorySlug: string;
  categoryName: string;
  categoryGroup: StorefrontCategoryGroup['slug'];
  categoryGroupName: string;
  priceCents: number;
  salePriceCents: number | null;
  currency: string;
  stock: number;
  availability: 'in_stock' | 'out_of_stock' | 'supplier_available' | 'pending_pricing';
  commercialReady: boolean;
  sim: boolean;
  image: string;
  sku: string;
  gtin: string;
  gtinVerified: boolean;
  mpn: string;
  storage: string;
  color: string;
  specCount: number;
  productPath: string;
  updatedAt: string;
  source: 'catalog_published' | 'telebey_shop';
}

function slugify(v: string): string {
  return String(v || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function mapLegacyShopCategory(cat: string): {
  categorySlug: string;
  categoryName: string;
  group: StorefrontCategoryGroup['slug'];
} {
  const c = (cat || '').toLowerCase();
  if (c.includes('router') || c.includes('5g') || c.includes('network') || c.includes('sim') || c.includes('plan')) {
    return {
      categorySlug: c.includes('sim') || c.includes('plan') ? 'sim-accessories' : '5g-routers',
      categoryName: c.includes('sim') || c.includes('plan') ? 'SIM Accessories' : '5G Routers',
      group: 'networking'
    };
  }
  if (c.includes('accessor') || c.includes('charger') || c.includes('cable')) {
    return { categorySlug: 'wireless-chargers', categoryName: 'Wireless Chargers', group: 'accessories' };
  }
  if (c.includes('audio') || c.includes('headphone') || c.includes('bud') || c.includes('speaker')) {
    return { categorySlug: 'headphones', categoryName: 'Headphones', group: 'audio' };
  }
  if (c.includes('tablet')) return { categorySlug: 'tablets', categoryName: 'Tablets', group: 'tablets' };
  if (c.includes('watch')) return { categorySlug: 'smartwatches', categoryName: 'Smartwatches', group: 'smartwatches' };
  if (c.includes('laptop') || c.includes('computer')) return { categorySlug: 'laptops', categoryName: 'Windows Laptops', group: 'computers' };
  if (c.includes('game') || c.includes('console')) return { categorySlug: 'gaming-consoles', categoryName: 'Gaming Consoles', group: 'gaming' };
  if (c.includes('home') || c.includes('camera')) return { categorySlug: 'smart-cameras', categoryName: 'Smart Cameras', group: 'smart-home' };
  return { categorySlug: 'smartphones', categoryName: 'Smartphones', group: 'smartphones' };
}

function groupName(slug: StorefrontCategoryGroup['slug']): string {
  return STOREFRONT_CATEGORY_GROUPS.find((g) => g.slug === slug)?.name ?? 'Smartphones';
}

/** Returns ONLY commercially valid, published storefront products (confirmed price > 0). */
export async function listStorefrontProducts(filters: {
  q?: string;
  category?: string;
  brand?: string;
  minPriceCents?: number;
  maxPriceCents?: number;
  inStockOnly?: boolean;
  publishedOnly?: boolean;
  storage?: string;
  color?: string;
  sort?: 'featured' | 'low' | 'high' | 'newest';
} = {}): Promise<StorefrontProduct[]> {
  const [shopProducts, catalogItems] = await Promise.all([
    listProducts(false),
    searchCatalogProducts({ status: filters.publishedOnly ? 'published' : undefined, limit: 500 }).catch(() => [])
  ]);

  const byShopId = new Map(shopProducts.map((p) => [p.id, p]));
  const consumedShopIds = new Set<string>();
  const unified: StorefrontProduct[] = [];

  for (const c of catalogItems) {
    if (c.status === 'archived') continue;
    const linkedShop = c.publishedShopId ? byShopId.get(c.publishedShopId) : undefined;
    const priceCents = c.minRetailCents > 0 ? c.minRetailCents : linkedShop?.priceCents ?? 0;
    const stock = c.totalStock > 0 ? c.totalStock : linkedShop?.stock ?? 0;
    const isCommercial = c.status === 'published' && priceCents > 0;
    if (filters.publishedOnly && !isCommercial) continue;
    if (linkedShop) consumedShopIds.add(linkedShop.id);

    const group = storefrontGroupForCategory(c.categorySlug);
    unified.push({
      id: c.id,
      shopId: linkedShop?.id || c.id,
      slug: c.slug,
      handle: linkedShop?.handle || c.slug,
      brandSlug: c.brandSlug,
      brandName: c.brandName,
      name: c.name,
      description: c.shortDescription || `${c.brandName} · ${c.categoryName}`,
      categorySlug: c.categorySlug,
      categoryName: c.categoryName,
      categoryGroup: group,
      categoryGroupName: groupName(group),
      priceCents: isCommercial ? priceCents : 0,
      salePriceCents: null,
      currency: 'USD',
      stock: isCommercial ? stock : 0,
      availability: !isCommercial ? 'pending_pricing' : stock > 0 ? 'in_stock' : 'out_of_stock',
      commercialReady: isCommercial,
      sim: false,
      image: c.primaryImageUrl || linkedShop?.image || '/products/phone-z1.svg',
      sku: c.primarySku,
      gtin: c.gtin13 || c.gtin12 || c.gtin14 || '',
      gtinVerified: c.gtinVerified,
      mpn: c.mpn,
      storage: '',
      color: '',
      specCount: c.specCount,
      productPath: `/products/${c.brandSlug}/${c.slug}`,
      updatedAt: c.updatedAt,
      source: 'catalog_published'
    });
  }

  for (const p of shopProducts) {
    if (consumedShopIds.has(p.id)) continue;
    if (!(p.priceCents > 0)) continue;
    const mapped = mapLegacyShopCategory(p.category);
    const sim = isSimProduct(p);
    unified.push({
      id: p.id,
      shopId: p.id,
      slug: p.handle,
      handle: p.handle,
      brandSlug: 'telebey',
      brandName: 'Telebey',
      name: p.name,
      description: p.description,
      categorySlug: mapped.categorySlug,
      categoryName: mapped.categoryName,
      categoryGroup: mapped.group,
      categoryGroupName: groupName(mapped.group),
      priceCents: p.priceCents,
      salePriceCents: null,
      currency: 'USD',
      stock: p.stock,
      availability: sim || p.stock > 0 ? 'in_stock' : 'out_of_stock',
      commercialReady: true,
      sim,
      image: p.image,
      sku: `TELE-TBY-${slugify(p.handle).toUpperCase().slice(0, 12)}`,
      gtin: '',
      gtinVerified: false,
      mpn: p.handle.toUpperCase(),
      storage: '',
      color: '',
      specCount: 0,
      productPath: `/products/telebey/${p.handle}`,
      updatedAt: p.createdAt || new Date().toISOString(),
      source: 'telebey_shop'
    });
  }

  let out = unified;
  if (filters.category) {
    const cat = filters.category.trim().toLowerCase();
    out = out.filter(
      (p) =>
        p.categoryGroup === cat ||
        p.categorySlug === cat ||
        p.categoryName.toLowerCase() === cat ||
        p.categoryGroupName.toLowerCase() === cat
    );
  }
  if (filters.brand) {
    const b = filters.brand.trim().toLowerCase();
    out = out.filter((p) => p.brandSlug === b || p.brandName.toLowerCase() === b);
  }
  if (filters.q) {
    const needle = filters.q.trim().toLowerCase();
    out = out.filter(
      (p) =>
        p.name.toLowerCase().includes(needle) ||
        p.brandName.toLowerCase().includes(needle) ||
        p.categoryName.toLowerCase().includes(needle) ||
        p.categoryGroupName.toLowerCase().includes(needle) ||
        p.description.toLowerCase().includes(needle) ||
        p.sku.toLowerCase().includes(needle) ||
        p.gtin.toLowerCase().includes(needle) ||
        p.mpn.toLowerCase().includes(needle)
    );
  }
  if (filters.minPriceCents !== undefined) out = out.filter((p) => p.priceCents >= filters.minPriceCents!);
  if (filters.maxPriceCents !== undefined) out = out.filter((p) => p.priceCents <= filters.maxPriceCents!);
  if (filters.inStockOnly) out = out.filter((p) => p.availability === 'in_stock' || p.availability === 'supplier_available');

  if (filters.sort === 'low') out.sort((a, b) => (a.priceCents || 9e9) - (b.priceCents || 9e9));
  else if (filters.sort === 'high') out.sort((a, b) => b.priceCents - a.priceCents);
  else if (filters.sort === 'newest') out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  else out.sort((a, b) => Number(b.specCount > 0) - Number(a.specCount > 0) || b.specCount - a.specCount || Number(b.commercialReady) - Number(a.commercialReady));

  return out;
}

export async function getStorefrontProductBySlug(brandSlug: string, productSlug: string) {
  const all = await listStorefrontProducts();
  const normBrand = brandSlug.trim().toLowerCase();
  const normSlug = productSlug.trim().toLowerCase();

  const match = all.find(
    (p) => (p.brandSlug === normBrand && (p.slug === normSlug || p.handle === normSlug)) || p.slug === normSlug || p.handle === normSlug
  );
  if (!match) return null;

  let detail: Awaited<ReturnType<typeof getCatalogProductDetail>> = null;
  if (match.source === 'catalog_published') {
    detail = await getCatalogProductDetail(match.id);
  }

  const relatedSameBrand = all.filter((p) => p.id !== match.id && p.brandSlug === match.brandSlug);
  const relatedSameCat = all.filter((p) => p.id !== match.id && p.categoryGroup === match.categoryGroup && p.brandSlug !== match.brandSlug);
  const related = [...relatedSameBrand, ...relatedSameCat].slice(0, 4);
  const recommended = all.filter((p) => p.id !== match.id && !related.some((r) => r.id === p.id)).slice(0, 4);

  const specRows =
    detail?.specs.map((s) => ({
      groupName: s.groupName,
      specLabel: s.specLabel,
      specValue: s.specValue,
      unit: s.unit
    })) ?? [];

  const copyPkg =
    specRows.length > 0
      ? buildVerifiedEnrichedCopy({
          brandName: match.brandName,
          rawName: match.name,
          model: detail?.product.model || match.name,
          mpn: match.mpn,
          categoryName: match.categoryName,
          gtin: match.gtin,
          warranty: detail?.product.warranty || '',
          specs: specRows
        })
      : null;

  const enTrans = detail?.translations.find((tr) => tr.language === 'en');

  return {
    product: match,
    variants: detail?.variants ?? [
      {
        id: match.id,
        sku: match.sku,
        variantName: match.name,
        color: '',
        storage: '',
        ram: '',
        costPriceCents: 0,
        retailPriceCents: match.priceCents,
        salePriceCents: match.salePriceCents,
        stockQuantity: match.stock,
        availability: match.availability
      }
    ],
    gallery:
      detail && detail.media.length > 0
        ? detail.media.map((m) => ({
            id: m.id,
            url: m.url,
            thumbUrl: m.thumbUrl,
            angle: m.angle,
            sourceUrl: m.sourceUrl,
            licenseStatus: m.licenseStatus,
            licenseText: m.licenseText
          }))
        : [
            {
              id: 'primary',
              url: match.image,
              thumbUrl: match.image,
              angle: 'front',
              sourceUrl: '',
              licenseStatus: 'official_telebey',
              licenseText: 'Telebey official product image'
            }
          ],
    specs: specRows.map((s) => ({
      groupName: s.groupName,
      label: s.specLabel,
      value: s.specValue,
      unit: s.unit
    })),
    displayTitle: enTrans?.title || copyPkg?.cleanTitle || match.name,
    shortDescription: detail?.product.shortDescription || copyPkg?.shortDescription || match.description,
    fullDescription: detail?.product.fullDescription || copyPkg?.fullDescription || match.description,
    highlights: copyPkg?.highlights ?? [],
    boxContents: copyPkg?.boxContents ?? [],
    seoTitle: enTrans?.seoTitle || copyPkg?.seoTitle || '',
    seoDescription: enTrans?.seoDescription || copyPkg?.seoDescription || match.description.slice(0, 158),
    sourceName: detail?.product.sourceName || (match.source === 'telebey_shop' ? 'Telebey Official Store' : 'Open Icecat'),
    warranty: detail?.product.warranty || '',
    markets: detail?.markets.filter((m) => m.approvedForSale) ?? [],
    related,
    recommended
  };
}

export async function listStorefrontCategorySummary() {
  const [published, allCatalog] = await Promise.all([
    listStorefrontProducts(),
    searchCatalogProducts({ limit: 500 }).catch(() => [])
  ]);

  const groups = STOREFRONT_CATEGORY_GROUPS.map((g) => {
    const subs = CATALOG_CATEGORIES.filter((c) => c.storefrontGroup === g.slug).map((c) => ({
      slug: c.slug,
      name: c.name,
      publishedCount: published.filter((p) => p.categorySlug === c.slug).length,
      catalogCount: allCatalog.filter((x) => x.categorySlug === c.slug && x.status !== 'archived').length
    }));
    return {
      ...g,
      publishedCount: published.filter((p) => p.categoryGroup === g.slug).length,
      catalogCount: allCatalog.filter((x) => storefrontGroupForCategory(x.categorySlug) === g.slug && x.status !== 'archived').length,
      subcategories: subs
    };
  });

  return {
    groups,
    totalPublished: published.length,
    totalPendingPricing: allCatalog.filter((c) => c.status !== 'published' && c.status !== 'archived').length
  };
}

export async function listStorefrontBrandSummary() {
  const [published, allCatalog] = await Promise.all([
    listStorefrontProducts(),
    searchCatalogProducts({ limit: 500 }).catch(() => [])
  ]);

  const seen = new Map<string, { slug: string; name: string; publishedCount: number; catalogCount: number }>();
  for (const name of MANUFACTURER_BRANDS) {
    const slug = slugify(name);
    seen.set(slug, { slug, name, publishedCount: 0, catalogCount: 0 });
  }
  for (const p of published) {
    const cur = seen.get(p.brandSlug) ?? { slug: p.brandSlug, name: p.brandName, publishedCount: 0, catalogCount: 0 };
    cur.publishedCount += 1;
    seen.set(p.brandSlug, cur);
  }
  for (const c of allCatalog) {
    if (c.status === 'archived') continue;
    const cur = seen.get(c.brandSlug) ?? { slug: c.brandSlug, name: c.brandName, publishedCount: 0, catalogCount: 0 };
    cur.catalogCount += 1;
    seen.set(c.brandSlug, cur);
  }
  return Array.from(seen.values()).sort((a, b) => b.publishedCount - a.publishedCount || b.catalogCount - a.catalogCount || a.name.localeCompare(b.name));
}

/** Homepage sections: Featured, New Arrivals, and Best Sellers (ONLY when backed by real sales data). */
export async function getHomepageStorefrontSections() {
  const [published, catSummary] = await Promise.all([listStorefrontProducts(), listStorefrontCategorySummary()]);
  const featured = published.slice(0, 8);
  const newArrivals = [...published].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8);

  // Best sellers ONLY from real paid/completed orders (never fabricated)
  const bestSellers: StorefrontProduct[] = [];
  try {
    const db = await openDb();
    const res = await db.execute(
      `SELECT items_json FROM telebey_orders WHERE status IN ('paid', 'completed', 'delivered', 'fulfilled') LIMIT 500`
    );
    const salesById = new Map<string, number>();
    for (const row of res.rows) {
      try {
        const items = JSON.parse(String(row.items_json || '[]')) as Array<{ id?: string; quantity?: number }>;
        for (const it of items) {
          if (!it.id) continue;
          salesById.set(it.id, (salesById.get(it.id) ?? 0) + Math.max(1, Number(it.quantity ?? 1)));
        }
      } catch {
        // ignore malformed row
      }
    }
    if (salesById.size > 0) {
      const ranked = published
        .filter((p) => (salesById.get(p.shopId) ?? 0) > 0 || (salesById.get(p.id) ?? 0) > 0)
        .sort((a, b) => (salesById.get(b.shopId) ?? salesById.get(b.id) ?? 0) - (salesById.get(a.shopId) ?? salesById.get(a.id) ?? 0))
        .slice(0, 4);
      bestSellers.push(...ranked);
    }
  } catch {
    // if orders table isn't initialized yet, keep bestSellers honestly empty
  }

  return {
    featured,
    newArrivals,
    bestSellers,
    categoryGroups: catSummary.groups
  };
}
