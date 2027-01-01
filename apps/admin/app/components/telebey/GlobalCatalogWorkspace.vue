<script setup lang="ts">
import {
  CheckCircle2,
  CloudDownload,
  Database,
  Globe,
  Image as ImageIcon,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Wrench,
} from 'lucide-vue-next';

type SubTab = 'catalog' | 'sources' | 'imports' | 'media' | 'qc' | 'markets' | 'sync';

interface CategoryDef {
  slug: string;
  name: string;
  department: string;
}

interface CatalogProductSummary {
  id: string;
  slug: string;
  brandSlug: string;
  brandName: string;
  manufacturer: string;
  categorySlug: string;
  categoryName: string;
  department: string;
  name: string;
  model: string;
  productFamily: string;
  mpn: string;
  gtin8: string;
  gtin12: string;
  gtin13: string;
  gtin14: string;
  gtinVerified: boolean;
  gs1Prefix: string;
  primarySku: string;
  shortDescription: string;
  status: string;
  qcScore: number;
  qcIssues: string[];
  sourceName: string;
  publishedShopId: string | null;
  primaryImageUrl: string;
  variantCount: number;
  mediaCount: number;
  specCount: number;
  minRetailCents: number;
  totalStock: number;
  updatedAt: string;
}

interface CatalogSource {
  id: string;
  name: string;
  kind: string;
  baseUrl: string;
  docsUrl: string;
  enabled: boolean;
  requiresCredentials: boolean;
  hasCredentials: boolean;
  status: string;
  lastTestedAt: string | null;
  lastTestMessage: string;
  requiredFields: string[];
}

interface ImportJob {
  id: string;
  sourceId: string;
  mode: string;
  status: string;
  totalItems: number;
  processedItems: number;
  importedCount: number;
  updatedCount: number;
  duplicateCount: number;
  failedCount: number;
  imagesDownloaded: number;
  startedAt: string;
  finishedAt: string | null;
  actor: string;
}

interface FailedImportError {
  id: string;
  jobId: string;
  sourceId: string;
  itemRef: string;
  stage: string;
  errorMessage: string;
  retryCount: number;
  createdAt: string;
}

interface MediaItem {
  id: string;
  productId: string;
  productName: string;
  sha256: string;
  isDuplicate: boolean;
  sourceUrl: string;
  mimeType: string;
  bytes: number;
  width: number;
  height: number;
  hasWebp: boolean;
  hasAvif: boolean;
  hasThumb: boolean;
  angle: string;
  isPrimary: boolean;
  licenseStatus: string;
  licenseText: string;
  url: string;
  thumbUrl: string;
  createdAt: string;
}

interface SyncSchedule {
  id: string;
  name: string;
  jobType: string;
  intervalMinutes: number;
  enabled: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  lastStatus: string;
  lastSummary: string;
}

interface ProductDetail {
  product: CatalogProductSummary & { fullDescription: string; sourceProductId: string };
  variants: Array<{
    id: string;
    sku: string;
    variantName: string;
    color: string;
    storage: string;
    ram: string;
    costPriceCents: number;
    retailPriceCents: number;
    salePriceCents: number | null;
    stockQuantity: number;
    availability: string;
    warrantyMonths: number | null;
  }>;
  specs: Array<{ id: string; groupName: string; specKey: string; specLabel: string; specValue: string; unit: string }>;
  media: MediaItem[];
  markets: Array<{
    countryCode: string;
    currency: string;
    retailPriceMinor: number;
    salePriceMinor: number | null;
    vatPct: number;
    stockQuantity: number;
    isAvailable: boolean;
    approvedForSale: boolean;
    shippingNotes: string;
    restrictions: string;
    warrantyTerms: string;
  }>;
  translations: Array<{
    language: string;
    title: string;
    shortDescription: string;
    fullDescription: string;
    seoTitle: string;
    seoDescription: string;
  }>;
}

const emit = defineEmits<{ (e: 'published'): void }>();
const { problem, money } = useTelebey();

const subTab = ref<SubTab>('catalog');
const loading = ref(true);
const busy = ref(false);
const error = ref('');
const notice = ref('');

const stats = ref({
  totalProducts: 0,
  totalVariants: 0,
  totalSpecs: 0,
  totalMedia: 0,
  verifiedGtins: 0,
  awaitingReview: 0,
  publishedCount: 0,
  failedImportErrors: 0,
  categoriesCount: 0,
  brandsCount: 0,
});

const categories = ref<CategoryDef[]>([]);
const brands = ref<Array<{ slug: string; name: string }>>([]);
const marketDefs = ref<Array<{ countryCode: string; countryName: string; currency: string; defaultVatPct: number }>>([]);
const languages = ref<string[]>(['en', 'ar', 'nl', 'fr', 'de', 'es']);

const products = ref<CatalogProductSummary[]>([]);
const sources = ref<CatalogSource[]>([]);
const jobs = ref<ImportJob[]>([]);
const failedQueue = ref<FailedImportError[]>([]);
const mediaData = ref<{
  items: MediaItem[];
  duplicateHashes: string[];
  missingImageProducts: Array<{ id: string; name: string; brandName: string; primarySku: string }>;
}>({ items: [], duplicateHashes: [], missingImageProducts: [] });

const qcData = ref<{
  totalProducts: number;
  verifiedGtinCount: number;
  awaitingReviewCount: number;
  approvedCount: number;
  buckets: {
    missingGtin: CatalogProductSummary[];
    invalidGtin: CatalogProductSummary[];
    missingSpecs: CatalogProductSummary[];
    missingImages: CatalogProductSummary[];
    unverified: CatalogProductSummary[];
    duplicateGtins: Array<{ gtin14: string; productIds: string[] }>;
  };
}>({
  totalProducts: 0,
  verifiedGtinCount: 0,
  awaitingReviewCount: 0,
  approvedCount: 0,
  buckets: { missingGtin: [], invalidGtin: [], missingSpecs: [], missingImages: [], unverified: [], duplicateGtins: [] },
});

const syncData = ref<{
  schedules: SyncSchedule[];
  logs: Array<{ id: string; scheduleId: string; jobType: string; status: string; summary: string; createdAt: string }>;
}>({ schedules: [], logs: [] });

// Filters
const filters = ref({
  q: '',
  department: '',
  category: '',
  brand: '',
  status: '',
  storage: '',
  color: '',
  country: '',
  inStockOnly: false,
  gtinVerifiedOnly: false,
});

// Product detail drawer/modal
const detailOpen = ref(false);
const detailLoading = ref(false);
const detail = ref<ProductDetail | null>(null);
const editForm = ref({
  name: '',
  model: '',
  categorySlug: '',
  mpn: '',
  gtin13: '',
  retailDollars: 0,
  costDollars: 0,
  stockQuantity: 0,
  shortDescription: '',
});

// Manual product creation modal
const createOpen = ref(false);
const createForm = ref({
  brandName: '',
  name: '',
  model: '',
  categorySlug: 'smartphones',
  mpn: '',
  gtin: '',
  color: '',
  storage: '',
  ram: '',
  costDollars: 0,
  retailDollars: 0,
  stockQuantity: 0,
  imageUrl: '',
  shortDescription: '',
});

// Source credential editor
const sourceCreds = ref<Record<string, Record<string, string>>>({});
const sourceTesting = ref<Record<string, boolean>>({});

// Import Center state
const importForm = ref({
  sourceId: 'open_icecat' as 'open_icecat' | 'techspecs' | 'suppliers',
  mode: 'seed_batch' as 'seed_batch' | 'lookup' | 'feed',
  brandFilter: '',
  categoryFilter: '',
  lookupBrand: '',
  lookupMpn: '',
  lookupGtin: '',
  query: '',
  feedFormat: 'json' as 'json' | 'csv' | 'xml',
  feedContent: '',
  downloadImages: true,
  maxImagesPerProduct: 3,
});
const importRunning = ref(false);
const workbookUploading = ref(false);
const workbookFileName = ref('');
const workbookBase64 = ref('');
const enrichingId = ref('');
const enrichingAll = ref(false);

async function aiEnrichProduct(productId: string) {
  enrichingId.value = productId;
  error.value = '';
  try {
    const res = await $fetch<{ result: { name: string; totalMedia: number; newImagesDownloaded: number; totalSpecs: number } }>('/api/telebey/catalog/enrich', {
      method: 'POST',
      body: { action: 'enrich_one', productId, maxImages: 8 },
    });
    const r = res.result;
    notice.value = `AI Enriched ${r.name}: ${r.totalMedia} gallery images (+${r.newImagesDownloaded} new), ${r.totalSpecs} verified specs, SEO & description updated.`;
    await loadOverview();
    if (detail.value?.product.id === productId) await openDetail(productId);
  } catch (e) {
    error.value = problem(e);
  } finally {
    enrichingId.value = '';
  }
}

async function aiEnrichAllProducts() {
  enrichingAll.value = true;
  error.value = '';
  try {
    const res = await $fetch<{ report: { processed: number; succeeded: number; failed: number; totalNewImages: number } }>('/api/telebey/catalog/enrich', {
      method: 'POST',
      body: { action: 'enrich_all', maxImages: 6, limit: 100 },
    });
    const r = res.report;
    notice.value = `AI Enrich All finished: ${r.succeeded}/${r.processed} products enriched (+${r.totalNewImages} new images downloaded, ${r.failed} failed).`;
    await loadOverview();
  } catch (e) {
    error.value = problem(e);
  } finally {
    enrichingAll.value = false;
  }
}

function onWorkbookSelected(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  workbookFileName.value = file.name;
  const reader = new FileReader();
  reader.onload = () => {
    const res = String(reader.result || '');
    workbookBase64.value = res.includes(',') ? res.split(',')[1] || '' : res;
  };
  reader.readAsDataURL(file);
}

async function uploadTelebeyWorkbook() {
  if (!workbookBase64.value) return;
  workbookUploading.value = true;
  error.value = '';
  try {
    const res = await $fetch<{
      summary: {
        brandsImported: number;
        categoriesImported: number;
        productsCreated: number;
        productsUpdated: number;
        pricingUpdated: number;
        inventoryUpdated: number;
        skippedExamples: number;
      };
    }>('/api/telebey/catalog/workbook', {
      method: 'POST',
      body: {
        filename: workbookFileName.value || 'telebey-workbook.xlsx',
        base64: workbookBase64.value,
        downloadImages: importForm.value.downloadImages,
      },
    });
    const s = res.summary;
    notice.value = `Excel workbook imported: ${s.productsCreated} created, ${s.productsUpdated} updated, ${s.pricingUpdated} pricing rows, ${s.inventoryUpdated} stock rows (${s.skippedExamples} example rows safely skipped).`;
    workbookBase64.value = '';
    workbookFileName.value = '';
    await loadOverview();
  } catch (e) {
    error.value = problem(e);
  } finally {
    workbookUploading.value = false;
  }
}

// QC state
const qcBucket = ref<'unverified' | 'missingGtin' | 'invalidGtin' | 'missingSpecs' | 'missingImages'>('unverified');
const selectedQcIds = ref<string[]>([]);

// Markets & Translations state
const marketProductId = ref('');
const marketDetail = ref<ProductDetail | null>(null);
const marketRows = ref<Record<string, { retailMajor: number; vatPct: number; stockQuantity: number; isAvailable: boolean; approvedForSale: boolean; shippingNotes: string; restrictions: string; warrantyTerms: string }>>({});
const transLang = ref('ar');
const transForm = ref({ title: '', shortDescription: '', fullDescription: '', seoTitle: '', seoDescription: '' });

const departments = ['ELECTRONICS', 'AUDIO', 'ACCESSORIES', 'CONNECTIVITY', 'SMART HOME'];

async function loadOverview() {
  loading.value = true;
  error.value = '';
  try {
    const ov = await $fetch<any>('/api/telebey/catalog/overview');
    stats.value = ov.stats;
    categories.value = ov.categories || [];
    brands.value = ov.brands || [];
    marketDefs.value = ov.markets || [];
    languages.value = ov.languages || ['en', 'ar', 'nl', 'fr', 'de', 'es'];
    sources.value = ov.sources || [];
    jobs.value = ov.jobs || [];
    failedQueue.value = ov.failedQueue || [];
    qcData.value = ov.qc || qcData.value;
    syncData.value = ov.sync || syncData.value;

    for (const s of sources.value) {
      if (!sourceCreds.value[s.id]) {
        sourceCreds.value[s.id] = Object.fromEntries((s.requiredFields || []).map((f) => [f, '']));
      }
    }

    await Promise.all([loadProducts(), loadMedia()]);
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

async function loadProducts() {
  try {
    const query: Record<string, string> = {};
    if (filters.value.q.trim()) query.q = filters.value.q.trim();
    if (filters.value.department) query.department = filters.value.department;
    if (filters.value.category) query.category = filters.value.category;
    if (filters.value.brand) query.brand = filters.value.brand;
    if (filters.value.status) query.status = filters.value.status;
    if (filters.value.storage.trim()) query.storage = filters.value.storage.trim();
    if (filters.value.color.trim()) query.color = filters.value.color.trim();
    if (filters.value.country) query.country = filters.value.country;
    if (filters.value.inStockOnly) query.inStockOnly = '1';
    if (filters.value.gtinVerifiedOnly) query.gtinVerifiedOnly = '1';
    const res = await $fetch<{ items: CatalogProductSummary[] }>('/api/telebey/catalog/products', { query });
    products.value = res.items || [];
    if (!marketProductId.value && products.value.length > 0) {
      marketProductId.value = products.value[0]!.id;
    }
  } catch (e) {
    error.value = problem(e);
  }
}

async function loadMedia() {
  try {
    mediaData.value = await $fetch('/api/telebey/catalog/media');
  } catch {
    // non-fatal
  }
}

async function openDetail(productId: string) {
  detailOpen.value = true;
  detailLoading.value = true;
  detail.value = null;
  try {
    const res = await $fetch<ProductDetail>(`/api/telebey/catalog/products/${productId}`);
    detail.value = res;
    const v = res.variants[0];
    editForm.value = {
      name: res.product.name,
      model: res.product.model,
      categorySlug: res.product.categorySlug,
      mpn: res.product.mpn,
      gtin13: res.product.gtin13 || res.product.gtin12 || res.product.gtin14 || '',
      retailDollars: Number(((v?.retailPriceCents || 0) / 100).toFixed(2)),
      costDollars: Number(((v?.costPriceCents || 0) / 100).toFixed(2)),
      stockQuantity: v?.stockQuantity || 0,
      shortDescription: res.product.shortDescription,
    };
  } catch (e) {
    error.value = problem(e);
    detailOpen.value = false;
  } finally {
    detailLoading.value = false;
  }
}

async function saveDetail() {
  if (!detail.value) return;
  busy.value = true;
  error.value = '';
  try {
    const res = await $fetch<ProductDetail>(`/api/telebey/catalog/products/${detail.value.product.id}`, {
      method: 'PATCH',
      body: {
        action: 'update',
        name: editForm.value.name,
        model: editForm.value.model,
        categorySlug: editForm.value.categorySlug,
        mpn: editForm.value.mpn,
        gtin13: editForm.value.gtin13,
        costPriceCents: Math.round(Number(editForm.value.costDollars || 0) * 100),
        retailPriceCents: Math.round(Number(editForm.value.retailDollars || 0) * 100),
        stockQuantity: Number(editForm.value.stockQuantity || 0),
        shortDescription: editForm.value.shortDescription,
      },
    });
    detail.value = res;
    notice.value = `Saved ${res.product.name}.`;
    await loadOverview();
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}

async function approveOrPublish(productId: string, publishToShop: boolean) {
  busy.value = true;
  error.value = '';
  try {
    const body: Record<string, unknown> = { action: publishToShop ? 'publish' : 'approve', publishToShop };
    if (detail.value && detail.value.product.id === productId) {
      body.retailPriceCents = Math.round(Number(editForm.value.retailDollars || 0) * 100);
      body.stockQuantity = Number(editForm.value.stockQuantity || 0);
    }
    const res = await $fetch<ProductDetail>(`/api/telebey/catalog/products/${productId}`, { method: 'PATCH', body });
    if (detail.value?.product.id === productId) detail.value = res;
    notice.value = publishToShop ? `Published ${res.product.name} to Telebey /shop.` : `Approved ${res.product.name}.`;
    await loadOverview();
    if (publishToShop) emit('published');
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}

async function archiveProduct(productId: string) {
  busy.value = true;
  error.value = '';
  try {
    await $fetch(`/api/telebey/catalog/products/${productId}`, { method: 'DELETE' });
    notice.value = 'Product safely archived (no records deleted).';
    detailOpen.value = false;
    await loadOverview();
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}

async function createManualProduct() {
  busy.value = true;
  error.value = '';
  try {
    await $fetch('/api/telebey/catalog/products', {
      method: 'POST',
      body: {
        brandName: createForm.value.brandName,
        name: createForm.value.name,
        model: createForm.value.model || createForm.value.name,
        categorySlug: createForm.value.categorySlug,
        mpn: createForm.value.mpn,
        gtins: createForm.value.gtin ? [createForm.value.gtin] : [],
        color: createForm.value.color,
        storage: createForm.value.storage,
        ram: createForm.value.ram,
        costPriceCents: Math.round(Number(createForm.value.costDollars || 0) * 100),
        retailPriceCents: Math.round(Number(createForm.value.retailDollars || 0) * 100),
        stockQuantity: Number(createForm.value.stockQuantity || 0),
        imageUrl: createForm.value.imageUrl,
        shortDescription: createForm.value.shortDescription,
      },
    });
    createOpen.value = false;
    notice.value = `Created ${createForm.value.name} in Global Catalog.`;
    await loadOverview();
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}

async function saveSource(s: CatalogSource) {
  busy.value = true;
  error.value = '';
  try {
    const creds = sourceCreds.value[s.id] || {};
    const nonEmptyCreds = Object.fromEntries(Object.entries(creds).filter(([, v]) => String(v || '').trim() !== ''));
    const res = await $fetch<{ sources: CatalogSource[] }>('/api/telebey/catalog/sources', {
      method: 'POST',
      body: {
        action: 'save',
        sourceId: s.id,
        enabled: s.enabled,
        baseUrl: s.baseUrl,
        credentials: Object.keys(nonEmptyCreds).length ? nonEmptyCreds : undefined,
      },
    });
    sources.value = res.sources;
    notice.value = `Saved ${s.name} configuration (credentials encrypted with AES-256-GCM).`;
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}

async function testSource(sourceId: string) {
  sourceTesting.value[sourceId] = true;
  error.value = '';
  try {
    const res = await $fetch<{ testResult: { ok: boolean; status: string; message: string }; sources: CatalogSource[] }>('/api/telebey/catalog/sources', {
      method: 'POST',
      body: { action: 'test', sourceId },
    });
    sources.value = res.sources;
    notice.value = `${sourceId}: ${res.testResult.message}`;
  } catch (e) {
    error.value = problem(e);
  } finally {
    sourceTesting.value[sourceId] = false;
  }
}

async function startImport() {
  importRunning.value = true;
  error.value = '';
  notice.value = '';
  try {
    const body: Record<string, unknown> = {
      action: 'run',
      sourceId: importForm.value.sourceId,
      mode: importForm.value.mode,
      downloadImages: importForm.value.downloadImages,
      maxImagesPerProduct: Number(importForm.value.maxImagesPerProduct || 3),
    };
    if (importForm.value.mode === 'seed_batch') {
      if (importForm.value.brandFilter) body.brandFilter = importForm.value.brandFilter;
      if (importForm.value.categoryFilter) body.categoryFilter = importForm.value.categoryFilter;
    } else if (importForm.value.mode === 'lookup') {
      if (importForm.value.sourceId === 'open_icecat') {
        body.targets = [
          {
            gtin: importForm.value.lookupGtin.trim() || undefined,
            brand: importForm.value.lookupBrand.trim() || undefined,
            productCode: importForm.value.lookupMpn.trim() || undefined,
          },
        ];
      } else {
        body.query = importForm.value.query.trim();
      }
    } else if (importForm.value.mode === 'feed') {
      body.feedFormat = importForm.value.feedFormat;
      body.feedContent = importForm.value.feedContent;
    }

    const res = await $fetch<{ job: ImportJob }>('/api/telebey/catalog/imports', { method: 'POST', body });
    const j = res.job;
    notice.value = `Import ${j.id} finished (${j.status}): ${j.importedCount} imported, ${j.updatedCount} updated, ${j.imagesDownloaded} images downloaded, ${j.failedCount} failed.`;
    await loadOverview();
  } catch (e) {
    error.value = problem(e);
  } finally {
    importRunning.value = false;
  }
}

async function controlJob(jobId: string, action: 'pause' | 'resume') {
  try {
    await $fetch('/api/telebey/catalog/imports', { method: 'POST', body: { action, jobId } });
    notice.value = `Job ${jobId} ${action}d.`;
    await loadOverview();
  } catch (e) {
    error.value = problem(e);
  }
}

async function bulkApproveQc(publishToShop: boolean) {
  if (!selectedQcIds.value.length) return;
  busy.value = true;
  error.value = '';
  try {
    const res = await $fetch<{ approved: string[]; failed: Array<{ id: string; error: string }> }>('/api/telebey/catalog/qc', {
      method: 'POST',
      body: { action: 'bulk_approve', productIds: selectedQcIds.value, publishToShop },
    });
    notice.value = `${publishToShop ? 'Published' : 'Approved'} ${res.approved.length} product(s).`;
    selectedQcIds.value = [];
    await loadOverview();
    if (publishToShop) emit('published');
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}

async function loadMarketProduct() {
  if (!marketProductId.value) return;
  try {
    const res = await $fetch<ProductDetail>(`/api/telebey/catalog/products/${marketProductId.value}`);
    marketDetail.value = res;
    const rows: typeof marketRows.value = {};
    for (const def of marketDefs.value) {
      const existing = res.markets.find((m) => m.countryCode === def.countryCode);
      rows[def.countryCode] = {
        retailMajor: Number(((existing?.retailPriceMinor ?? 0) / 100).toFixed(2)),
        vatPct: existing?.vatPct ?? def.defaultVatPct,
        stockQuantity: existing?.stockQuantity ?? 0,
        isAvailable: existing?.isAvailable ?? false,
        approvedForSale: existing?.approvedForSale ?? false,
        shippingNotes: existing?.shippingNotes ?? '',
        restrictions: existing?.restrictions ?? '',
        warrantyTerms: existing?.warrantyTerms ?? '',
      };
    }
    marketRows.value = rows;
    syncTranslationForm();
  } catch (e) {
    error.value = problem(e);
  }
}

function syncTranslationForm() {
  const tr = marketDetail.value?.translations.find((t) => t.language === transLang.value);
  transForm.value = {
    title: tr?.title || marketDetail.value?.product.name || '',
    shortDescription: tr?.shortDescription || '',
    fullDescription: tr?.fullDescription || '',
    seoTitle: tr?.seoTitle || '',
    seoDescription: tr?.seoDescription || '',
  };
}

async function saveMarketRow(countryCode: string) {
  const row = marketRows.value[countryCode];
  if (!row || !marketProductId.value) return;
  busy.value = true;
  error.value = '';
  try {
    const def = marketDefs.value.find((m) => m.countryCode === countryCode);
    await $fetch('/api/telebey/catalog/markets', {
      method: 'PUT',
      body: {
        kind: 'market',
        productId: marketProductId.value,
        countryCode,
        currency: def?.currency || 'USD',
        retailPriceMinor: Math.round(Number(row.retailMajor || 0) * 100),
        vatPct: Number(row.vatPct || 0),
        stockQuantity: Number(row.stockQuantity || 0),
        isAvailable: row.isAvailable,
        approvedForSale: row.approvedForSale,
        shippingNotes: row.shippingNotes,
        restrictions: row.restrictions,
        warrantyTerms: row.warrantyTerms,
      },
    });
    notice.value = `Saved ${countryCode} market settings.`;
    await loadMarketProduct();
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}

async function saveTranslation() {
  if (!marketProductId.value) return;
  busy.value = true;
  error.value = '';
  try {
    await $fetch('/api/telebey/catalog/markets', {
      method: 'PUT',
      body: {
        kind: 'translation',
        productId: marketProductId.value,
        language: transLang.value,
        ...transForm.value,
      },
    });
    notice.value = `Saved ${transLang.value.toUpperCase()} localization.`;
    await loadMarketProduct();
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}

async function runSyncNow(scheduleId: string) {
  busy.value = true;
  error.value = '';
  try {
    const res = await $fetch<{ result: { summary: string }; schedules: SyncSchedule[]; logs: typeof syncData.value.logs }>('/api/telebey/catalog/sync', {
      method: 'POST',
      body: { action: 'trigger', scheduleId },
    });
    syncData.value = { schedules: res.schedules, logs: res.logs };
    notice.value = res.result.summary;
    await loadOverview();
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}

async function toggleSchedule(s: SyncSchedule) {
  try {
    const res = await $fetch<{ schedules: SyncSchedule[]; logs: typeof syncData.value.logs }>('/api/telebey/catalog/sync', {
      method: 'POST',
      body: { action: 'update', scheduleId: s.id, enabled: !s.enabled, intervalMinutes: s.intervalMinutes },
    });
    syncData.value = res;
    notice.value = `${s.name} ${!s.enabled ? 'enabled' : 'paused'}.`;
  } catch (e) {
    error.value = problem(e);
  }
}

function formatBytes(b: number) {
  if (!b) return '0 B';
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1048576).toFixed(2)} MB`;
}

watch(subTab, (next) => {
  if (next === 'markets' && marketProductId.value && !marketDetail.value) {
    void loadMarketProduct();
  }
});
watch(marketProductId, () => {
  if (subTab.value === 'markets') void loadMarketProduct();
});
watch(transLang, syncTranslationForm);

onMounted(loadOverview);
</script>

<template>
  <div class="gc-wrap">
    <!-- Top KPI strip -->
    <div class="gc-kpis">
      <div class="gc-kpi">
        <span class="gc-kpi-label">Catalog Products</span>
        <strong>{{ stats.totalProducts }}</strong>
        <span class="gc-kpi-sub">{{ stats.totalVariants }} variants · {{ stats.categoriesCount }} categories</span>
      </div>
      <div class="gc-kpi">
        <span class="gc-kpi-label">Verified GTINs (GS1)</span>
        <strong>{{ stats.verifiedGtins }}</strong>
        <span class="gc-kpi-sub">{{ stats.totalSpecs }} technical specs indexed</span>
      </div>
      <div class="gc-kpi">
        <span class="gc-kpi-label">Media Assets</span>
        <strong>{{ stats.totalMedia }}</strong>
        <span class="gc-kpi-sub">WebP / AVIF / SHA-256 deduped</span>
      </div>
      <div class="gc-kpi">
        <span class="gc-kpi-label">Published / Review</span>
        <strong>{{ stats.publishedCount }} / {{ stats.awaitingReview }}</strong>
        <span class="gc-kpi-sub">{{ stats.failedImportErrors }} open import errors</span>
      </div>
    </div>

    <!-- 7 Global Catalog Sub-Modules -->
    <div class="gc-subtabs">
      <button type="button" :class="['gc-subtab', { active: subTab === 'catalog' }]" @click="subTab = 'catalog'">
        <Database :size="14" /> Product Catalog
      </button>
      <button type="button" :class="['gc-subtab', { active: subTab === 'sources' }]" @click="subTab = 'sources'">
        <Wrench :size="14" /> Data Sources ({{ sources.length }})
      </button>
      <button type="button" :class="['gc-subtab', { active: subTab === 'imports' }]" @click="subTab = 'imports'">
        <CloudDownload :size="14" /> Import Center ({{ jobs.length }})
      </button>
      <button type="button" :class="['gc-subtab', { active: subTab === 'media' }]" @click="subTab = 'media'">
        <ImageIcon :size="14" /> Media Manager ({{ mediaData.items.length }})
      </button>
      <button type="button" :class="['gc-subtab', { active: subTab === 'qc' }]" @click="subTab = 'qc'">
        <ShieldCheck :size="14" /> Quality Control ({{ qcData.awaitingReviewCount }})
      </button>
      <button type="button" :class="['gc-subtab', { active: subTab === 'markets' }]" @click="subTab = 'markets'">
        <Globe :size="14" /> Global Markets ({{ marketDefs.length }})
      </button>
      <button type="button" :class="['gc-subtab', { active: subTab === 'sync' }]" @click="subTab = 'sync'">
        <RefreshCw :size="14" /> Synchronization
      </button>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>

    <!-- A. PRODUCT CATALOG -->
    <section v-if="subTab === 'catalog'" class="gc-section">
      <div class="cms-card gc-filter-bar">
        <div class="gc-search-wrap">
          <Search :size="15" />
          <input
            v-model="filters.q"
            class="form-input"
            placeholder="Search name, brand, model, Telebey SKU, EAN/GTIN, or MPN…"
            @keyup.enter="loadProducts"
          />
        </div>
        <select v-model="filters.department" class="form-input gc-sel" @change="loadProducts">
          <option value="">All Departments</option>
          <option v-for="d in departments" :key="d" :value="d">{{ d }}</option>
        </select>
        <select v-model="filters.category" class="form-input gc-sel" @change="loadProducts">
          <option value="">All Categories ({{ categories.length }})</option>
          <option v-for="c in categories" :key="c.slug" :value="c.slug">{{ c.department }} · {{ c.name }}</option>
        </select>
        <select v-model="filters.brand" class="form-input gc-sel" @change="loadProducts">
          <option value="">All Brands</option>
          <option v-for="b in brands" :key="b.slug" :value="b.slug">{{ b.name }}</option>
        </select>
        <select v-model="filters.status" class="form-input gc-sel" @change="loadProducts">
          <option value="">All Statuses</option>
          <option value="published">Published</option>
          <option value="approved">Approved</option>
          <option value="pending_review">Pending Review</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
        <input v-model="filters.storage" class="form-input gc-sm" placeholder="Storage (e.g. 256GB)" @keyup.enter="loadProducts" />
        <input v-model="filters.color" class="form-input gc-sm" placeholder="Color" @keyup.enter="loadProducts" />
        <label class="gc-check"><input v-model="filters.gtinVerifiedOnly" type="checkbox" @change="loadProducts" /> Verified GTIN</label>
        <label class="gc-check"><input v-model="filters.inStockOnly" type="checkbox" @change="loadProducts" /> In Stock</label>
        <button type="button" class="btn btn-secondary" @click="loadProducts">Apply</button>
        <button type="button" class="btn btn-secondary" :disabled="enrichingAll" @click="aiEnrichAllProducts">
          <Sparkles :size="14" /> {{ enrichingAll ? 'Enriching All…' : 'AI Enrich All Products' }}
        </button>
        <button type="button" class="btn btn-primary" @click="createOpen = true"><Plus :size="14" /> Manual Product</button>
      </div>

      <div class="cms-card tb-table-wrap">
        <p v-if="loading && !products.length" class="cms-muted gc-pad">Loading global catalog…</p>
        <div v-else-if="!products.length" class="gc-empty">
          <p>No catalog products match these filters yet.</p>
          <button type="button" class="btn btn-primary" @click="subTab = 'imports'">
            <CloudDownload :size="15" /> Open Import Center &amp; Import from Open Icecat
          </button>
        </div>
        <table v-else class="tb-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Identity (SKU / GTIN / MPN)</th>
              <th>Category</th>
              <th>Specs / Media</th>
              <th>QC Score</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in products" :key="p.id">
              <td>
                <div class="gc-prod-cell">
                  <img v-if="p.primaryImageUrl" :src="p.primaryImageUrl" :alt="p.name" class="gc-thumb" loading="lazy" />
                  <div v-else class="gc-thumb gc-thumb-empty">—</div>
                  <div>
                    <strong>{{ p.name }}</strong>
                    <div class="cms-muted">{{ p.brandName }} · {{ p.sourceName }}</div>
                  </div>
                </div>
              </td>
              <td>
                <code class="gc-code">{{ p.primarySku }}</code>
                <div class="cms-muted">
                  GTIN:
                  <span :class="['gc-pill', p.gtinVerified ? 'ok' : 'warn']">
                    {{ p.gtin13 || p.gtin12 || p.gtin14 || 'Missing' }}
                  </span>
                </div>
                <div v-if="p.mpn" class="cms-muted">MPN: {{ p.mpn }}</div>
              </td>
              <td>
                <strong>{{ p.categoryName }}</strong>
                <div class="cms-muted">{{ p.department }}</div>
              </td>
              <td>
                <div>{{ p.specCount }} specs · {{ p.mediaCount }} imgs</div>
                <div class="cms-muted">{{ p.variantCount }} var · {{ money(p.minRetailCents) }}</div>
              </td>
              <td>
                <div class="gc-score"><strong>{{ p.qcScore }}%</strong></div>
                <div v-if="p.qcIssues.length" class="cms-muted">{{ p.qcIssues.slice(0, 2).join(', ') }}</div>
              </td>
              <td>
                <span :class="['gc-pill', p.status === 'published' ? 'ok' : p.status === 'approved' ? 'info' : 'warn']">
                  {{ p.status }}
                </span>
              </td>
              <td>
                <div class="gc-actions">
                  <button type="button" class="btn btn-secondary btn-sm" @click="openDetail(p.id)">Inspect</button>
                  <button type="button" class="btn btn-secondary btn-sm" :disabled="enrichingId === p.id" @click="aiEnrichProduct(p.id)">
                    {{ enrichingId === p.id ? 'Enriching…' : 'AI Enrich' }}
                  </button>
                  <button
                    v-if="p.status !== 'published'"
                    type="button"
                    class="btn btn-primary btn-sm"
                    :disabled="busy"
                    @click="approveOrPublish(p.id, true)"
                  >
                    Publish
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- B. DATA SOURCE MANAGEMENT -->
    <section v-else-if="subTab === 'sources'" class="gc-grid">
      <div v-for="s in sources" :key="s.id" class="cms-card gc-card">
        <div class="gc-card-head">
          <div>
            <h3>{{ s.name }}</h3>
            <div class="cms-muted">{{ s.kind }} · <a :href="s.docsUrl" target="_blank" rel="noopener">{{ s.docsUrl }}</a></div>
          </div>
          <span :class="['gc-pill', s.status === 'connected' ? 'ok' : s.status === 'credentials_required' ? 'warn' : 'info']">
            {{ s.status }}
          </span>
        </div>
        <p v-if="s.lastTestMessage" class="gc-note">{{ s.lastTestMessage }}</p>
        <div class="cms-form">
          <label class="cms-field w-full">
            <span class="cms-label">API Base URL</span>
            <input v-model="s.baseUrl" class="form-input" />
          </label>
          <label v-for="field in s.requiredFields" :key="field" class="cms-field w-half">
            <span class="cms-label">{{ field }} {{ s.hasCredentials ? '(configured — leave blank to keep)' : '' }}</span>
            <input
              v-model="sourceCreds[s.id]![field]"
              :type="field.toLowerCase().includes('key') || field.toLowerCase().includes('token') ? 'password' : 'text'"
              class="form-input"
              :placeholder="s.requiresCredentials ? `Enter ${field}` : `Optional ${field}`"
            />
          </label>
          <label class="cms-check-row w-full"><input v-model="s.enabled" type="checkbox" /> Source Enabled</label>
        </div>
        <div class="gc-actions">
          <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="saveSource(s)">Save Encrypted Credentials</button>
          <button type="button" class="btn btn-secondary btn-sm" :disabled="sourceTesting[s.id]" @click="testSource(s.id)">
            {{ sourceTesting[s.id] ? 'Testing…' : 'Test Connection' }}
          </button>
        </div>
      </div>
    </section>

    <!-- C. IMPORT CENTER -->
    <section v-else-if="subTab === 'imports'" class="gc-section">
      <div class="cms-card gc-card">
        <h3>Telebey 10-Sheet Excel Database Workbook (.xlsx)</h3>
        <p class="cms-muted">
          Supports the official 10-sheet Telebey Product Import Template v1.0 (<code>Brands</code>, <code>Categories</code>, <code>Products</code>, <code>Variants</code>, <code>Images</code>, <code>Specifications</code>, <code>Pricing</code>, <code>Inventory</code>, <code>Suppliers</code>).
          Download the live database as <code>.xlsx</code>, fill in your confirmed selling prices &amp; stock per country, and upload it back. Placeholder <code>EXAMPLE-*</code> rows are automatically skipped.
        </p>
        <div class="gc-actions">
          <a href="/api/telebey/catalog/workbook" download="telebey-product-catalog-database.xlsx" class="btn btn-secondary">
            <CloudDownload :size="15" /> Download Live Database (.xlsx)
          </a>
          <input type="file" accept=".xlsx" class="form-input" style="max-width: 280px" @change="onWorkbookSelected" />
          <button type="button" class="btn btn-primary" :disabled="!workbookBase64 || workbookUploading" @click="uploadTelebeyWorkbook">
            <Upload :size="15" /> {{ workbookUploading ? 'Importing Workbook…' : 'Upload & Import .xlsx' }}
          </button>
        </div>
      </div>

      <div class="cms-card gc-card">
        <h3>Run Verified Product Import Pipeline (12-Stage Idempotent Engine)</h3>
        <p class="cms-muted">
          Connects directly to Open Icecat Live JSON API, TechSpecs API (when credentials are set), or authorized supplier JSON/XML/CSV feeds.
          Downloads official product images, deduplicates via SHA-256, generates WebP/AVIF/360px thumbnails, validates GS1 GTINs, and generates Telebey SKUs.
        </p>
        <div class="cms-form">
          <label class="cms-field w-third">
            <span class="cms-label">Data Source</span>
            <select v-model="importForm.sourceId" class="form-input">
              <option value="open_icecat">Open Icecat Live API (Verified Public)</option>
              <option value="techspecs">TechSpecs API (Requires API Key)</option>
              <option value="suppliers">Authorized Supplier Feed (JSON/XML/CSV)</option>
            </select>
          </label>
          <label class="cms-field w-third">
            <span class="cms-label">Import Mode</span>
            <select v-model="importForm.mode" class="form-input">
              <option value="seed_batch">Verified Electronics Batch (Open Icecat)</option>
              <option value="lookup">Single GTIN / Brand + MPN Lookup</option>
              <option value="feed">Supplier Feed Import (JSON / XML / CSV)</option>
            </select>
          </label>
          <label class="cms-field w-third">
            <span class="cms-label">Max Images / Product</span>
            <input v-model.number="importForm.maxImagesPerProduct" type="number" min="0" max="10" class="form-input" />
          </label>

          <template v-if="importForm.mode === 'seed_batch'">
            <label class="cms-field w-half">
              <span class="cms-label">Filter by Brand (optional)</span>
              <input v-model="importForm.brandFilter" class="form-input" placeholder="e.g. Samsung, Sony, Apple, TP-Link" />
            </label>
            <label class="cms-field w-half">
              <span class="cms-label">Filter by Category Slug (optional)</span>
              <select v-model="importForm.categoryFilter" class="form-input">
                <option value="">All Seed Categories</option>
                <option v-for="c in categories" :key="c.slug" :value="c.slug">{{ c.name }}</option>
              </select>
            </label>
          </template>

          <template v-else-if="importForm.mode === 'lookup'">
            <template v-if="importForm.sourceId === 'open_icecat'">
              <label class="cms-field w-third">
                <span class="cms-label">GTIN / EAN-13</span>
                <input v-model="importForm.lookupGtin" class="form-input" placeholder="e.g. 8806095308234" />
              </label>
              <label class="cms-field w-third">
                <span class="cms-label">Brand</span>
                <input v-model="importForm.lookupBrand" class="form-input" placeholder="e.g. Samsung" />
              </label>
              <label class="cms-field w-third">
                <span class="cms-label">MPN / Product Code</span>
                <input v-model="importForm.lookupMpn" class="form-input" placeholder="e.g. SM-S928BZKGEUB" />
              </label>
            </template>
            <label v-else class="cms-field w-full">
              <span class="cms-label">Search Query (TechSpecs)</span>
              <input v-model="importForm.query" class="form-input" placeholder="e.g. iPhone 16 Pro" />
            </label>
          </template>

          <template v-else>
            <label class="cms-field w-third">
              <span class="cms-label">Feed Format</span>
              <select v-model="importForm.feedFormat" class="form-input">
                <option value="json">JSON</option>
                <option value="csv">CSV / Excel CSV</option>
                <option value="xml">XML</option>
              </select>
            </label>
            <label class="cms-field w-full">
              <span class="cms-label">Authorized Supplier Feed Payload</span>
              <textarea
                v-model="importForm.feedContent"
                rows="6"
                class="form-input"
                placeholder='Paste JSON array, CSV rows (brand,name,mpn,gtin,price,stock,image), or XML <product> feed'
              />
            </label>
          </template>

          <label class="cms-check-row w-full">
            <input v-model="importForm.downloadImages" type="checkbox" /> Download official images + generate WebP/AVIF/360px thumbnails
          </label>
        </div>

        <div class="gc-actions">
          <button type="button" class="btn btn-primary" :disabled="importRunning" @click="startImport">
            <Upload :size="15" /> {{ importRunning ? 'Importing Live Data…' : 'Start Import Job' }}
          </button>
        </div>
      </div>

      <div class="cms-card tb-table-wrap">
        <h4 class="gc-pad-head">Import History &amp; Job Queue</h4>
        <table class="tb-table">
          <thead>
            <tr>
              <th>Job ID</th>
              <th>Source / Mode</th>
              <th>Status</th>
              <th>Progress</th>
              <th>Imported / Updated / Dup / Failed</th>
              <th>Images</th>
              <th>Control</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="j in jobs" :key="j.id">
              <td><code class="gc-code">{{ j.id }}</code></td>
              <td>{{ j.sourceId }} · {{ j.mode }}</td>
              <td><span :class="['gc-pill', j.status === 'completed' ? 'ok' : j.status === 'failed' ? 'err' : 'info']">{{ j.status }}</span></td>
              <td>{{ j.processedItems }} / {{ j.totalItems }}</td>
              <td>{{ j.importedCount }} / {{ j.updatedCount }} / {{ j.duplicateCount }} / {{ j.failedCount }}</td>
              <td>{{ j.imagesDownloaded }}</td>
              <td>
                <div class="gc-actions">
                  <button v-if="j.status === 'running'" type="button" class="btn btn-secondary btn-sm" @click="controlJob(j.id, 'pause')">
                    <Pause :size="13" /> Pause
                  </button>
                  <button v-if="j.status === 'paused'" type="button" class="btn btn-secondary btn-sm" @click="controlJob(j.id, 'resume')">
                    <Play :size="13" /> Resume
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="failedQueue.length" class="cms-card tb-table-wrap">
        <h4 class="gc-pad-head">Failed Import Queue ({{ failedQueue.length }})</h4>
        <table class="tb-table">
          <thead>
            <tr>
              <th>Item Ref</th>
              <th>Source</th>
              <th>Stage</th>
              <th>Error</th>
              <th>Time</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="e in failedQueue" :key="e.id">
              <td><code class="gc-code">{{ e.itemRef }}</code></td>
              <td>{{ e.sourceId }}</td>
              <td>{{ e.stage }}</td>
              <td>{{ e.errorMessage }}</td>
              <td>{{ e.createdAt.slice(0, 19).replace('T', ' ') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- D. MEDIA MANAGER -->
    <section v-else-if="subTab === 'media'" class="gc-section">
      <div v-if="mediaData.missingImageProducts.length" class="cms-card gc-card">
        <h4>Products Missing Images ({{ mediaData.missingImageProducts.length }})</h4>
        <div class="gc-chips">
          <span v-for="m in mediaData.missingImageProducts" :key="m.id" class="gc-pill warn">
            {{ m.brandName }} {{ m.name }} ({{ m.primarySku }})
          </span>
        </div>
      </div>

      <div class="gc-media-grid">
        <div v-for="m in mediaData.items" :key="m.id" class="cms-card gc-media-card">
          <img :src="m.thumbUrl" :alt="m.productName" class="gc-media-img" loading="lazy" />
          <div class="gc-media-body">
            <strong>{{ m.productName }}</strong>
            <div class="cms-muted">{{ m.width }}×{{ m.height }} · {{ formatBytes(m.bytes) }} · {{ m.angle }}</div>
            <div class="gc-chips">
              <span class="gc-pill ok">{{ m.licenseStatus }}</span>
              <span v-if="m.hasWebp" class="gc-pill info">WebP</span>
              <span v-if="m.hasAvif" class="gc-pill info">AVIF</span>
              <span v-if="m.hasThumb" class="gc-pill info">Thumb</span>
              <span v-if="m.isDuplicate" class="gc-pill warn">Duplicate SHA-256</span>
            </div>
            <a :href="m.sourceUrl" target="_blank" rel="noopener" class="gc-src-link">Original source ↗</a>
          </div>
        </div>
      </div>
    </section>

    <!-- E. QUALITY CONTROL -->
    <section v-else-if="subTab === 'qc'" class="gc-section">
      <div class="cms-card gc-card">
        <div class="gc-qc-tabs">
          <button type="button" :class="['gc-subtab', { active: qcBucket === 'unverified' }]" @click="qcBucket = 'unverified'">
            Pending Review ({{ qcData.buckets.unverified.length }})
          </button>
          <button type="button" :class="['gc-subtab', { active: qcBucket === 'missingGtin' }]" @click="qcBucket = 'missingGtin'">
            Missing GTIN ({{ qcData.buckets.missingGtin.length }})
          </button>
          <button type="button" :class="['gc-subtab', { active: qcBucket === 'invalidGtin' }]" @click="qcBucket = 'invalidGtin'">
            Invalid GTIN ({{ qcData.buckets.invalidGtin.length }})
          </button>
          <button type="button" :class="['gc-subtab', { active: qcBucket === 'missingSpecs' }]" @click="qcBucket = 'missingSpecs'">
            Missing Specs ({{ qcData.buckets.missingSpecs.length }})
          </button>
          <button type="button" :class="['gc-subtab', { active: qcBucket === 'missingImages' }]" @click="qcBucket = 'missingImages'">
            Missing Images ({{ qcData.buckets.missingImages.length }})
          </button>
        </div>

        <div class="gc-actions" style="margin-top: 0.75rem">
          <button type="button" class="btn btn-secondary btn-sm" :disabled="!selectedQcIds.length || busy" @click="bulkApproveQc(false)">
            <CheckCircle2 :size="14" /> Approve Selected ({{ selectedQcIds.length }})
          </button>
          <button type="button" class="btn btn-primary btn-sm" :disabled="!selectedQcIds.length || busy" @click="bulkApproveQc(true)">
            <Sparkles :size="14" /> Approve &amp; Publish to /shop ({{ selectedQcIds.length }})
          </button>
        </div>
      </div>

      <div class="cms-card tb-table-wrap">
        <table class="tb-table">
          <thead>
            <tr>
              <th>Select</th>
              <th>Product</th>
              <th>SKU / GTIN</th>
              <th>QC Score</th>
              <th>Issues</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in qcData.buckets[qcBucket]" :key="p.id">
              <td><input v-model="selectedQcIds" type="checkbox" :value="p.id" /></td>
              <td><strong>{{ p.name }}</strong><div class="cms-muted">{{ p.brandName }} · {{ p.categoryName }}</div></td>
              <td><code class="gc-code">{{ p.primarySku }}</code><div class="cms-muted">{{ p.gtin13 || 'No GTIN' }}</div></td>
              <td><strong>{{ p.qcScore }}%</strong></td>
              <td>{{ p.qcIssues.join(', ') || 'None' }}</td>
              <td>
                <button type="button" class="btn btn-secondary btn-sm" @click="openDetail(p.id)">Fix / Review</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- F. GLOBAL MARKETS & TRANSLATIONS -->
    <section v-else-if="subTab === 'markets'" class="gc-section">
      <div class="cms-card gc-card">
        <label class="cms-field w-full">
          <span class="cms-label">Select Product for Multi-Country Pricing &amp; Localization</span>
          <select v-model="marketProductId" class="form-input">
            <option v-for="p in products" :key="p.id" :value="p.id">{{ p.brandName }} — {{ p.name }} ({{ p.primarySku }})</option>
          </select>
        </label>
      </div>

      <div v-if="marketDetail" class="cms-card tb-table-wrap">
        <h4 class="gc-pad-head">Country Commercial Matrix (Compliance: Approved for Sale defaults OFF)</h4>
        <table class="tb-table">
          <thead>
            <tr>
              <th>Market</th>
              <th>Retail Price</th>
              <th>VAT %</th>
              <th>Stock</th>
              <th>Available</th>
              <th>Approved for Sale</th>
              <th>Shipping / Restrictions</th>
              <th>Save</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="def in marketDefs" :key="def.countryCode">
              <td><strong>{{ def.countryCode }}</strong><div class="cms-muted">{{ def.countryName }} ({{ def.currency }})</div></td>
              <td><input v-model.number="marketRows[def.countryCode]!.retailMajor" type="number" step="0.01" min="0" class="form-input gc-num" /></td>
              <td><input v-model.number="marketRows[def.countryCode]!.vatPct" type="number" step="0.5" min="0" max="50" class="form-input gc-num" /></td>
              <td><input v-model.number="marketRows[def.countryCode]!.stockQuantity" type="number" min="0" class="form-input gc-num" /></td>
              <td><input v-model="marketRows[def.countryCode]!.isAvailable" type="checkbox" /></td>
              <td><input v-model="marketRows[def.countryCode]!.approvedForSale" type="checkbox" /></td>
              <td><input v-model="marketRows[def.countryCode]!.shippingNotes" class="form-input" placeholder="Shipping / warranty note" /></td>
              <td>
                <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="saveMarketRow(def.countryCode)">Save</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="marketDetail" class="cms-card gc-card">
        <h4>Multi-Language Catalog Translations (EN, AR, NL, FR, DE, ES)</h4>
        <div class="cms-form">
          <label class="cms-field w-third">
            <span class="cms-label">Language</span>
            <select v-model="transLang" class="form-input">
              <option v-for="l in languages" :key="l" :value="l">{{ l.toUpperCase() }}</option>
            </select>
          </label>
          <label class="cms-field w-full">
            <span class="cms-label">Localized Title</span>
            <input v-model="transForm.title" class="form-input" :dir="transLang === 'ar' ? 'rtl' : 'ltr'" />
          </label>
          <label class="cms-field w-full">
            <span class="cms-label">Short Description</span>
            <textarea v-model="transForm.shortDescription" rows="2" class="form-input" :dir="transLang === 'ar' ? 'rtl' : 'ltr'" />
          </label>
          <label class="cms-field w-half">
            <span class="cms-label">SEO Title</span>
            <input v-model="transForm.seoTitle" class="form-input" />
          </label>
          <label class="cms-field w-half">
            <span class="cms-label">SEO Meta Description</span>
            <input v-model="transForm.seoDescription" class="form-input" />
          </label>
        </div>
        <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="saveTranslation">Save Translation</button>
      </div>
    </section>

    <!-- G. SYNCHRONIZATION -->
    <section v-else-if="subTab === 'sync'" class="gc-section">
      <div class="cms-card tb-table-wrap">
        <h4 class="gc-pad-head">Scheduled Synchronization Jobs</h4>
        <table class="tb-table">
          <thead>
            <tr>
              <th>Job</th>
              <th>Interval</th>
              <th>Enabled</th>
              <th>Last Status &amp; Summary</th>
              <th>Last Run</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in syncData.schedules" :key="s.id">
              <td><strong>{{ s.name }}</strong><div class="cms-muted">{{ s.jobType }}</div></td>
              <td>Every {{ s.intervalMinutes }} min</td>
              <td>
                <button type="button" class="btn btn-secondary btn-sm" @click="toggleSchedule(s)">
                  {{ s.enabled ? 'Enabled' : 'Paused' }}
                </button>
              </td>
              <td>
                <span :class="['gc-pill', s.lastStatus === 'ok' ? 'ok' : s.lastStatus === 'error' ? 'err' : 'info']">{{ s.lastStatus }}</span>
                <div class="cms-muted">{{ s.lastSummary || 'Not run yet' }}</div>
              </td>
              <td>{{ s.lastRunAt ? s.lastRunAt.slice(0, 19).replace('T', ' ') : 'Never' }}</td>
              <td>
                <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="runSyncNow(s.id)">
                  <RefreshCw :size="13" /> Run Now
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="syncData.logs.length" class="cms-card tb-table-wrap">
        <h4 class="gc-pad-head">Sync Audit Log</h4>
        <table class="tb-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Job Type</th>
              <th>Status</th>
              <th>Summary</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="l in syncData.logs" :key="l.id">
              <td>{{ l.createdAt.slice(0, 19).replace('T', ' ') }}</td>
              <td>{{ l.jobType }}</td>
              <td><span :class="['gc-pill', l.status === 'ok' ? 'ok' : 'err']">{{ l.status }}</span></td>
              <td>{{ l.summary }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Product Detail & Edit Modal -->
    <AppModal :open="detailOpen" size="lg" :title="detail ? `${detail.product.brandName} · ${detail.product.name}` : 'Loading product…'" @close="detailOpen = false">
      <p v-if="detailLoading" class="cms-muted">Loading complete product record…</p>
      <div v-else-if="detail" class="gc-detail">
        <div class="gc-detail-top">
          <div class="gc-gallery">
            <img v-for="img in detail.media" :key="img.id" :src="img.thumbUrl" :alt="detail.product.name" class="gc-detail-img" />
          </div>
          <div class="cms-form">
            <label class="cms-field w-full"><span class="cms-label">Product Name</span><input v-model="editForm.name" class="form-input" /></label>
            <label class="cms-field w-half"><span class="cms-label">Model</span><input v-model="editForm.model" class="form-input" /></label>
            <label class="cms-field w-half"><span class="cms-label">Category</span>
              <select v-model="editForm.categorySlug" class="form-input">
                <option v-for="c in categories" :key="c.slug" :value="c.slug">{{ c.department }} · {{ c.name }}</option>
              </select>
            </label>
            <label class="cms-field w-half"><span class="cms-label">MPN</span><input v-model="editForm.mpn" class="form-input" /></label>
            <label class="cms-field w-half"><span class="cms-label">GTIN / EAN-13 (GS1 validated)</span><input v-model="editForm.gtin13" class="form-input" /></label>
            <label class="cms-field w-third"><span class="cms-label">Cost (USD)</span><input v-model.number="editForm.costDollars" type="number" step="0.01" class="form-input" /></label>
            <label class="cms-field w-third"><span class="cms-label">Retail (USD)</span><input v-model.number="editForm.retailDollars" type="number" step="0.01" class="form-input" /></label>
            <label class="cms-field w-third"><span class="cms-label">Stock</span><input v-model.number="editForm.stockQuantity" type="number" min="0" class="form-input" /></label>
            <label class="cms-field w-full"><span class="cms-label">Short Description</span><textarea v-model="editForm.shortDescription" rows="3" class="form-input" /></label>
          </div>
        </div>

        <div v-if="detail.specs.length" class="gc-spec-box">
          <h4>Verified Specifications ({{ detail.specs.length }})</h4>
          <div class="gc-spec-grid">
            <div v-for="sp in detail.specs.slice(0, 36)" :key="sp.id" class="gc-spec-item">
              <span class="cms-muted">{{ sp.specLabel }}</span>
              <strong>{{ sp.specValue }} {{ sp.unit }}</strong>
            </div>
          </div>
        </div>
      </div>
      <template #footer>
        <button v-if="detail" type="button" class="btn btn-secondary" :disabled="busy" @click="archiveProduct(detail.product.id)">Archive</button>
        <button v-if="detail" type="button" class="btn btn-secondary" :disabled="enrichingId === detail.product.id" @click="aiEnrichProduct(detail.product.id)">
          <Sparkles :size="14" /> {{ enrichingId === detail.product.id ? 'Enriching…' : 'AI Enrich Product' }}
        </button>
        <button v-if="detail" type="button" class="btn btn-secondary" :disabled="busy" @click="saveDetail">Save Changes</button>
        <button v-if="detail" type="button" class="btn btn-primary" :disabled="busy" @click="approveOrPublish(detail.product.id, true)">
          Approve &amp; Publish to /shop
        </button>
      </template>
    </AppModal>

    <!-- Manual Create Modal -->
    <AppModal :open="createOpen" size="md" title="Create Catalog Product" :busy="busy" @close="createOpen = false">
      <form id="gc-create-form" class="cms-form" @submit.prevent="createManualProduct">
        <label class="cms-field w-half"><span class="cms-label">Brand *</span><input v-model="createForm.brandName" required class="form-input" placeholder="e.g. Apple" /></label>
        <label class="cms-field w-half"><span class="cms-label">Product Name *</span><input v-model="createForm.name" required class="form-input" placeholder="e.g. iPhone 16 Pro" /></label>
        <label class="cms-field w-half"><span class="cms-label">Category</span>
          <select v-model="createForm.categorySlug" class="form-input">
            <option v-for="c in categories" :key="c.slug" :value="c.slug">{{ c.department }} · {{ c.name }}</option>
          </select>
        </label>
        <label class="cms-field w-half"><span class="cms-label">Model</span><input v-model="createForm.model" class="form-input" /></label>
        <label class="cms-field w-half"><span class="cms-label">MPN</span><input v-model="createForm.mpn" class="form-input" /></label>
        <label class="cms-field w-half"><span class="cms-label">GTIN / EAN-13</span><input v-model="createForm.gtin" class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">Color</span><input v-model="createForm.color" class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">Storage</span><input v-model="createForm.storage" class="form-input" placeholder="256GB" /></label>
        <label class="cms-field w-third"><span class="cms-label">Stock</span><input v-model.number="createForm.stockQuantity" type="number" min="0" class="form-input" /></label>
        <label class="cms-field w-half"><span class="cms-label">Cost (USD)</span><input v-model.number="createForm.costDollars" type="number" step="0.01" min="0" class="form-input" /></label>
        <label class="cms-field w-half"><span class="cms-label">Retail (USD)</span><input v-model.number="createForm.retailDollars" type="number" step="0.01" min="0" class="form-input" /></label>
        <label class="cms-field w-full"><span class="cms-label">Official Image URL (optional)</span><input v-model="createForm.imageUrl" class="form-input" placeholder="https://…" /></label>
        <label class="cms-field w-full"><span class="cms-label">Short Description</span><textarea v-model="createForm.shortDescription" rows="2" class="form-input" /></label>
      </form>
      <template #footer>
        <button type="button" class="btn btn-secondary" @click="createOpen = false">Cancel</button>
        <button type="submit" form="gc-create-form" class="btn btn-primary" :disabled="busy">Create Product</button>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.gc-wrap { display: flex; flex-direction: column; gap: 1rem; }
.gc-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 0.75rem; }
.gc-kpi { background: #fff; border: 1px solid var(--color-border, #e5e7eb); border-radius: 12px; padding: 0.9rem 1rem; display: flex; flex-direction: column; gap: 0.15rem; }
.gc-kpi strong { font-size: 1.45rem; line-height: 1.2; }
.gc-kpi-label { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #64748b); font-weight: 700; }
.gc-kpi-sub { font-size: 0.76rem; color: var(--color-text-muted, #64748b); }
.gc-subtabs { display: flex; flex-wrap: wrap; gap: 0.45rem; }
.gc-subtab { display: inline-flex; align-items: center; gap: 0.35rem; border: 1px solid var(--color-border, #e5e7eb); background: #fff; padding: 0.45rem 0.85rem; border-radius: 999px; font-size: 0.82rem; font-weight: 600; cursor: pointer; }
.gc-subtab.active { background: #0f172a; color: #fff; border-color: #0f172a; }
.gc-section { display: flex; flex-direction: column; gap: 0.9rem; }
.gc-filter-bar { display: flex; flex-wrap: wrap; gap: 0.55rem; align-items: center; padding: 0.85rem; }
.gc-search-wrap { display: flex; align-items: center; gap: 0.4rem; flex: 1 1 260px; }
.gc-sel { width: auto; min-width: 155px; }
.gc-sm { width: 125px; }
.gc-num { width: 92px; }
.gc-check { display: inline-flex; align-items: center; gap: 0.3rem; font-size: 0.82rem; white-space: nowrap; }
.gc-prod-cell { display: flex; align-items: center; gap: 0.65rem; min-width: 220px; }
.gc-thumb { width: 44px; height: 44px; object-fit: contain; border-radius: 8px; background: #f8fafc; border: 1px solid #e2e8f0; flex-shrink: 0; }
.gc-thumb-empty { display: grid; place-items: center; color: #94a3b8; font-size: 0.78rem; }
.gc-code { font-size: 0.76rem; background: #f1f5f9; padding: 0.12rem 0.4rem; border-radius: 5px; }
.gc-pill { display: inline-block; font-size: 0.72rem; font-weight: 700; padding: 0.14rem 0.5rem; border-radius: 999px; }
.gc-pill.ok { background: #dcfce7; color: #166534; }
.gc-pill.warn { background: #fef3c7; color: #92400e; }
.gc-pill.info { background: #dbeafe; color: #1e40af; }
.gc-pill.err { background: #fee2e2; color: #991b1b; }
.gc-actions { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
.btn-sm { padding: 0.34rem 0.65rem; font-size: 0.78rem; }
.gc-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 0.9rem; }
.gc-card { padding: 1rem 1.1rem; display: flex; flex-direction: column; gap: 0.75rem; }
.gc-card-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem; }
.gc-card h3, .gc-card h4 { margin: 0; font-size: 1rem; }
.gc-note { margin: 0; padding: 0.55rem 0.75rem; background: #f8fafc; border-radius: 8px; font-size: 0.82rem; color: #334155; }
.gc-pad { padding: 1rem; }
.gc-pad-head { margin: 0; padding: 0.85rem 1rem 0.35rem; font-size: 0.95rem; }
.gc-empty { padding: 2rem; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 0.75rem; }
.gc-chips { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.gc-media-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 0.85rem; }
.gc-media-card { overflow: hidden; display: flex; flex-direction: column; }
.gc-media-img { width: 100%; height: 155px; object-fit: contain; background: #f8fafc; padding: 0.5rem; border-bottom: 1px solid #e5e7eb; }
.gc-media-body { padding: 0.7rem; display: flex; flex-direction: column; gap: 0.4rem; font-size: 0.82rem; }
.gc-src-link { font-size: 0.76rem; color: #2563eb; text-decoration: none; }
.gc-qc-tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.gc-detail { display: flex; flex-direction: column; gap: 1rem; }
.gc-gallery { display: flex; gap: 0.5rem; overflow-x: auto; padding-bottom: 0.4rem; margin-bottom: 0.6rem; }
.gc-detail-img { width: 96px; height: 96px; object-fit: contain; border-radius: 8px; background: #f8fafc; border: 1px solid #e2e8f0; flex-shrink: 0; }
.gc-spec-box h4 { margin: 0 0 0.5rem; font-size: 0.92rem; }
.gc-spec-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 0.45rem; }
.gc-spec-item { display: flex; flex-direction: column; gap: 0.1rem; padding: 0.45rem 0.6rem; background: #f8fafc; border-radius: 8px; font-size: 0.8rem; }
</style>
