/**
 * Standalone CLI runner to execute a real, idempotent Open Icecat Live API import
 * and/or AI Enrichment workflow into the active Telebey database without modifying
 * existing shop products or customer data.
 */
import { enrichAllCatalogProducts, enrichSingleCatalogProduct } from './lib/server/catalog/enricher';
import { getCatalogOverview, runImportJob, searchCatalogProducts } from './lib/server/catalog/store';

async function main() {
  const mode = (process.env.CATALOG_CLI_MODE || 'seed').toLowerCase();
  const maxImages = Number(process.env.CATALOG_MAX_IMAGES || 6);

  if (mode === 'enrich_one' && process.env.CATALOG_TARGET_MPN) {
    const found = await searchCatalogProducts({ q: process.env.CATALOG_TARGET_MPN, limit: 5 });
    const target = found.find((p) => p.mpn.toLowerCase() === process.env.CATALOG_TARGET_MPN!.toLowerCase()) ?? found[0];
    if (!target) throw new Error(`Product with MPN ${process.env.CATALOG_TARGET_MPN} not found.`);
    const res = await enrichSingleCatalogProduct(target.id, { actor: 'cli:ai-enrich', maxImages });
    console.log(JSON.stringify({ mode, result: res }, null, 2));
    process.exit(0);
  }

  if (mode === 'enrich_all') {
    const report = await enrichAllCatalogProducts({ actor: 'cli:ai-enrich-all', maxImages });
    const overview = await getCatalogOverview();
    console.log(JSON.stringify({ mode, report: { processed: report.processed, succeeded: report.succeeded, failed: report.failed, totalNewImages: report.totalNewImages }, stats: overview.stats }, null, 2));
    process.exit(0);
  }

  const brandFilter = process.env.CATALOG_BRAND_FILTER || undefined;
  const categoryFilter = process.env.CATALOG_CATEGORY_FILTER || undefined;

  const job = await runImportJob({
    sourceId: 'open_icecat',
    mode: 'seed_batch',
    brandFilter,
    categoryFilter,
    downloadImages: true,
    maxImagesPerProduct: Number.isFinite(maxImages) ? maxImages : 3,
    actor: 'cli:seed-open-icecat'
  });

  const overview = await getCatalogOverview();
  const products = await searchCatalogProducts({ limit: 200 });

  console.log(
    JSON.stringify(
      {
        job,
        stats: overview.stats,
        failedQueue: overview.failedQueue.slice(0, 20),
        products: products.map((p) => ({
          id: p.id,
          brand: p.brandName,
          name: p.name,
          category: p.categorySlug,
          department: p.department,
          sku: p.primarySku,
          gtin13: p.gtin13 || p.gtin12 || p.gtin14,
          gtinVerified: p.gtinVerified,
          specs: p.specCount,
          media: p.mediaCount,
          qcScore: p.qcScore,
          status: p.status
        }))
      },
      null,
      2
    )
  );
  process.exit(0);
}

main().catch((err) => {
  console.error('Catalog CLI failed:', err);
  process.exit(1);
});
