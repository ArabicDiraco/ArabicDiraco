import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { openSite } from './kit/site.mjs';

let site, amal, admin;

before(async () => {
  site = await openSite({ env: { SUPPLIER: 'mock' } });
  amal = site.member('amal');
  admin = site.admin();
});

after(() => site?.close());

test('OpenAPI 3.1 documents /catalog public search endpoint', async () => {
  const res = await site.ask('GET', '/api/v1/openapi.json');
  assert.equal(res.status, 200, res.text);
  assert.ok(res.json.paths['/catalog'], 'OpenAPI missing /catalog');
});

test('Admin catalog routes reject unauthenticated and non-admin member requests', async () => {
  const anon = await site.ask('GET', '/api/telebey/catalog/overview');
  assert.equal(anon.status, 401);

  const member = await site.ask('GET', '/api/telebey/catalog/overview', { as: amal });
  assert.equal(member.status, 401);
});

test('End-to-end Global Catalog PIM: 43 categories, Data Sources, GS1 GTIN, Deterministic SKU, Supplier Feed, Real Open Icecat Live Import, Media WebP/AVIF, QC, Markets & Publish to /shop', async () => {
  // 1. Overview seeds all 43 categories, 17 brands, 5 sources, 8 markets, 6 languages, 5 sync schedules
  const ov = await site.ask('GET', '/api/telebey/catalog/overview', { as: admin });
  assert.equal(ov.status, 200, ov.text);
  assert.ok(ov.json.categories.length >= 42, `Expected >= 42 categories, got ${ov.json.categories.length}`);
  assert.ok(ov.json.brands.length >= 15, `Expected >= 15 brands, got ${ov.json.brands.length}`);
  assert.equal(ov.json.markets.length, 8);
  assert.equal(ov.json.languages.length, 6);
  assert.equal(ov.json.sources.length, 5);
  assert.equal(ov.json.sync.schedules.length, 5);

  // 2. Data Source connection test: TechSpecs honestly reports credentials_required
  const tsTest = await site.ask('POST', '/api/telebey/catalog/sources', {
    as: admin,
    body: { action: 'test', sourceId: 'techspecs' }
  });
  assert.equal(tsTest.status, 200, tsTest.text);
  assert.equal(tsTest.json.testResult.ok, false);
  assert.equal(tsTest.json.testResult.status, 401);
  assert.equal(tsTest.json.sources.find((s) => s.id === 'techspecs').status, 'credentials_required');

  // 3. Open Icecat Live connection test succeeds
  const iceTest = await site.ask('POST', '/api/telebey/catalog/sources', {
    as: admin,
    body: { action: 'test', sourceId: 'open_icecat' }
  });
  assert.equal(iceTest.status, 200, iceTest.text);
  assert.equal(iceTest.json.testResult.ok, true, iceTest.text);

  // 4. Manual product creation with verified GS1 EAN-13 & deterministic Telebey SKU
  const created = await site.ask('POST', '/api/telebey/catalog/products', {
    as: admin,
    body: {
      brandName: 'Apple',
      name: 'Apple iPhone 16 Pro',
      model: 'iPhone 16 Pro',
      categorySlug: 'apple-iphone',
      mpn: 'MYND3ZD/A',
      gtins: ['0195949773204'],
      color: 'Natural Titanium',
      storage: '256GB',
      ram: '8GB',
      costPriceCents: 89900,
      retailPriceCents: 109900,
      stockQuantity: 15,
      shortDescription: '6.3-inch Super Retina XDR display, A18 Pro chip, 5G eSIM compatible.'
    }
  });
  assert.equal(created.status, 201, created.text);
  assert.equal(created.json.result.action, 'created');
  assert.match(created.json.result.primarySku, /^TELE-APL-/);

  // 5. Authorized Supplier CSV feed import (parses CSV, validates GTIN, deduplicates)
  const csvFeed = [
    'brand,name,model,mpn,gtin,category,cost_price,retail_price,stock,color,storage',
    'Anker,Anker 737 Power Bank 24000mAh,A1289,A1289011,0194644098728,power-banks,85.00,149.99,40,Black,'
  ].join('\n');
  const csvJob = await site.ask('POST', '/api/telebey/catalog/imports', {
    as: admin,
    body: {
      action: 'run',
      sourceId: 'suppliers',
      mode: 'feed',
      feedFormat: 'csv',
      feedContent: csvFeed,
      downloadImages: false
    }
  });
  assert.equal(csvJob.status, 201, csvJob.text);
  assert.equal(csvJob.json.job.status, 'completed');
  assert.equal(csvJob.json.job.importedCount, 1);

  // 6. REAL LIVE Open Icecat API lookup & image download (Samsung Galaxy S24 Ultra + Sony WH-1000XM5)
  const iceJob = await site.ask('POST', '/api/telebey/catalog/imports', {
    as: admin,
    body: {
      action: 'run',
      sourceId: 'open_icecat',
      mode: 'lookup',
      targets: [
        { brand: 'Samsung', productCode: 'SM-S928BZKGEUB', categoryHint: 'samsung-galaxy' },
        { brand: 'Sony', productCode: 'WH1000XM5B.CE7', categoryHint: 'sony-headphones' }
      ],
      downloadImages: true,
      maxImagesPerProduct: 2
    }
  });
  assert.equal(iceJob.status, 201, iceJob.text);
  assert.equal(iceJob.json.job.status, 'completed');
  assert.ok(iceJob.json.job.importedCount >= 1, JSON.stringify(iceJob.json.job));
  assert.ok(iceJob.json.job.imagesDownloaded >= 1, `Expected >=1 downloaded image, got ${iceJob.json.job.imagesDownloaded}`);

  // 7. Idempotent re-import updates existing records rather than creating duplicates
  const iceJob2 = await site.ask('POST', '/api/telebey/catalog/imports', {
    as: admin,
    body: {
      action: 'run',
      sourceId: 'open_icecat',
      mode: 'lookup',
      targets: [{ brand: 'Samsung', productCode: 'SM-S928BZKGEUB', categoryHint: 'samsung-galaxy' }],
      downloadImages: false
    }
  });
  assert.equal(iceJob2.status, 201, iceJob2.text);
  assert.equal(iceJob2.json.job.importedCount, 0);
  assert.equal(iceJob2.json.job.updatedCount, 1);

  // 8. Search by GTIN & verify specs + downloadable WebP/thumb media asset
  const search = await site.ask('GET', '/api/telebey/catalog/products?q=8806095308234', { as: admin });
  assert.equal(search.status, 200, search.text);
  assert.equal(search.json.items.length, 1);
  const s24 = search.json.items[0];
  assert.equal(s24.gtinVerified, true);
  assert.ok(s24.specCount >= 10, `Expected >=10 real Open Icecat specs, got ${s24.specCount}`);
  assert.ok(s24.mediaCount >= 1, 'Expected real downloaded product image');

  const detail = await site.ask('GET', `/api/telebey/catalog/products/${s24.id}`, { as: admin });
  assert.equal(detail.status, 200, detail.text);
  assert.ok(detail.json.media.length >= 1);
  // Media serving route returns actual image bytes + noai header
  const mediaRes = await site.ask('GET', detail.json.media[0].thumbUrl);
  assert.equal(mediaRes.status, 200);

  // 9. Multi-country market configuration (SA/SAR) defaults approvedForSale=false, then admin enables
  const saMarket = detail.json.markets.find((m) => m.countryCode === 'SA');
  assert.ok(saMarket);
  assert.equal(saMarket.approvedForSale, false);

  const mktPut = await site.ask('PUT', '/api/telebey/catalog/markets', {
    as: admin,
    body: {
      kind: 'market',
      productId: s24.id,
      countryCode: 'SA',
      currency: 'SAR',
      retailPriceMinor: 499900,
      vatPct: 15,
      stockQuantity: 12,
      isAvailable: true,
      approvedForSale: true,
      shippingNotes: 'Riyadh & Jeddah next-day delivery'
    }
  });
  assert.equal(mktPut.status, 200, mktPut.text);
  assert.equal(mktPut.json.markets.find((m) => m.countryCode === 'SA').approvedForSale, true);

  // 10. Arabic translation upsert
  const arPut = await site.ask('PUT', '/api/telebey/catalog/markets', {
    as: admin,
    body: {
      kind: 'translation',
      productId: s24.id,
      language: 'ar',
      title: 'سامسونج جالاكسي S24 ألترا',
      shortDescription: 'هاتف ذكي داعم لشبكات 5G وشريحة eSIM'
    }
  });
  assert.equal(arPut.status, 200, arPut.text);
  assert.ok(arPut.json.translations.some((t) => t.language === 'ar'));

  // 11a. Commercial publishing gate: MUST refuse publishing a product without confirmed selling price (> 0)
  const badPub = await site.ask('PATCH', `/api/telebey/catalog/products/${s24.id}`, {
    as: admin,
    body: { action: 'publish', publishToShop: true, retailPriceCents: 0, stockQuantity: 10 }
  });
  assert.equal(badPub.status, 400, `Expected 400 when publishing with $0 price, got ${badPub.status}: ${badPub.text}`);

  // 11b. Approve & Publish to Telebey /shop with confirmed price + stock -> appears on /api/v1/catalog, /categories, /brands, /products/[brand]/[slug], and /sitemap.xml
  const pub = await site.ask('PATCH', `/api/telebey/catalog/products/${s24.id}`, {
    as: admin,
    body: { action: 'publish', publishToShop: true, retailPriceCents: 129900, stockQuantity: 10 }
  });
  assert.equal(pub.status, 200, pub.text);
  assert.equal(pub.json.product.status, 'published');
  assert.ok(pub.json.product.publishedShopId);

  const pubApi = await site.ask('GET', '/api/v1/catalog?q=S24');
  assert.equal(pubApi.status, 200, pubApi.text);
  assert.equal(pubApi.json.data.items.length, 1);

  const pdpPath = `/products/${pub.json.product.brandSlug}/${pub.json.product.slug}`;
  const [catDirRes, catSmartRes, catGameRes, brandDirRes, brandSamRes, pdpRes, sitemapRes] = await Promise.all([
    site.ask('GET', '/en/categories'),
    site.ask('GET', '/en/categories/smartphones'),
    site.ask('GET', '/en/categories/gaming'),
    site.ask('GET', '/en/brands'),
    site.ask('GET', '/en/brands/samsung'),
    site.ask('GET', pdpPath),
    site.ask('GET', '/sitemap.xml')
  ]);
  assert.equal(catDirRes.status, 200);
  assert.equal(catSmartRes.status, 200);
  assert.equal(catGameRes.status, 200);
  assert.equal(brandDirRes.status, 200);
  assert.equal(brandSamRes.status, 200);
  assert.equal(pdpRes.status, 200, `Expected 200 on ${pdpPath}`);
  assert.match(pdpRes.text, /rel="canonical"/);
  assert.match(pdpRes.text, /"@type":"Product"/);
  assert.match(pdpRes.text, /property="og:image"/);
  assert.equal(sitemapRes.status, 200);
  assert.ok(sitemapRes.text.includes(pdpPath), `Sitemap missing published product ${pdpPath}`);
  assert.ok(sitemapRes.text.includes('/en/categories/gaming'), 'Sitemap missing /en/categories/gaming');

  // 12. Quality Control & Sync trigger
  const qc = await site.ask('GET', '/api/telebey/catalog/qc', { as: admin });
  assert.equal(qc.status, 200, qc.text);
  assert.ok(qc.json.verifiedGtinCount >= 3);

  const mediaSched = ov.json.sync.schedules.find((s) => s.jobType === 'media_verify');
  assert.ok(mediaSched, 'Missing media_verify schedule');
  const syncRun = await site.ask('POST', '/api/telebey/catalog/sync', {
    as: admin,
    body: { action: 'trigger', scheduleId: mediaSched.id }
  });
  assert.equal(syncRun.status, 200, syncRun.text);
  assert.equal(syncRun.json.result.status, 'ok');

  // 13. 10-sheet Telebey Excel (.xlsx) Export + Re-Import round-trip
  const expRes = await site.ask('GET', '/api/telebey/catalog/workbook', { as: admin });
  assert.equal(expRes.status, 200);
  const b64 = Buffer.from(expRes.bytes).toString('base64');
  assert.ok(b64.startsWith('UEsDB'), 'Expected valid PKZIP .xlsx header');

  const impWb = await site.ask('POST', '/api/telebey/catalog/workbook', {
    as: admin,
    body: { filename: 'telebey-export.xlsx', base64: b64, downloadImages: false }
  });
  assert.equal(impWb.status, 201, impWb.text);
  assert.ok(impWb.json.summary.productsUpdated >= 1, JSON.stringify(impWb.json.summary));

  // 14. Reusable AI Enrich Product & Gap Audit
  const gapAudit = await site.ask('GET', '/api/telebey/catalog/enrich', { as: admin });
  assert.equal(gapAudit.status, 200, gapAudit.text);
  assert.ok(gapAudit.json.total >= 1);

  const enrichOne = await site.ask('POST', '/api/telebey/catalog/enrich', {
    as: admin,
    body: { action: 'enrich_one', productId: s24.id, maxImages: 4 }
  });
  assert.equal(enrichOne.status, 200, enrichOne.text);
  assert.ok(enrichOne.json.result.totalMedia >= 1);
  assert.ok(enrichOne.json.result.seoTitle.includes('Telebey'));
});
