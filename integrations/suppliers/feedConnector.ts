/**
 * Authorized Supplier Feed Connector (JSON, XML, CSV / Excel-CSV)
 * Normalizes supplier product, inventory, and pricing feeds into Telebey's canonical import format.
 */

export interface SupplierFeedRecord {
  externalId: string;
  brand: string;
  manufacturer: string;
  name: string;
  model: string;
  mpn: string;
  gtin: string;
  category: string;
  storage: string;
  color: string;
  costPriceCents: number;
  retailPriceCents: number;
  salePriceCents: number | null;
  currency: string;
  stock: number;
  availability: 'in_stock' | 'out_of_stock' | 'preorder' | 'discontinued';
  shippingWeightGrams: number;
  warranty: string;
  shortDescription: string;
  fullDescription: string;
  imageUrls: string[];
  specs: Record<string, string>;
}

function toCents(val: unknown): number {
  if (val === null || val === undefined || val === '') return 0;
  const n = Number(String(val).replace(/[^0-9.-]/g, ''));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function normalizeObject(raw: Record<string, any>): SupplierFeedRecord {
  const pick = (...keys: string[]): string => {
    for (const k of keys) {
      const direct = raw[k];
      if (direct !== undefined && direct !== null && String(direct).trim()) return String(direct).trim();
      const lower = Object.keys(raw).find((rk) => rk.toLowerCase() === k.toLowerCase());
      if (lower && raw[lower] !== undefined && raw[lower] !== null && String(raw[lower]).trim()) {
        return String(raw[lower]).trim();
      }
    }
    return '';
  };

  const stockNum = Math.max(0, Math.floor(Number(pick('stock', 'quantity', 'qty', 'inventory') || 0) || 0));
  const availRaw = pick('availability', 'status').toLowerCase();
  const availability: SupplierFeedRecord['availability'] =
    availRaw.includes('discontinued')
      ? 'discontinued'
      : availRaw.includes('preorder') || availRaw.includes('pre-order')
        ? 'preorder'
        : stockNum > 0 || availRaw.includes('in_stock') || availRaw === 'available'
          ? 'in_stock'
          : 'out_of_stock';

  const imgRaw = pick('images', 'image_urls', 'image', 'image_url', 'picture');
  const imageUrls = Array.isArray(raw.images)
    ? raw.images.map((x: unknown) => String(x || '').trim()).filter((u: string) => /^https?:\/\//i.test(u))
    : imgRaw
        .split(/[|;\n]+/)
        .map((s) => s.trim())
        .filter((u) => /^https?:\/\//i.test(u));

  const saleRaw = pick('sale_price', 'salePrice', 'promo_price');
  return {
    externalId: pick('id', 'external_id', 'sku', 'mpn', 'gtin', 'ean'),
    brand: pick('brand', 'manufacturer', 'make'),
    manufacturer: pick('manufacturer', 'brand'),
    name: pick('name', 'title', 'product_name', 'model'),
    model: pick('model', 'product_model', 'mpn', 'name'),
    mpn: pick('mpn', 'part_number', 'manufacturer_part_number', 'product_code'),
    gtin: pick('gtin', 'ean', 'ean13', 'upc', 'barcode', 'gtin13', 'gtin12'),
    category: pick('category', 'category_slug', 'department'),
    storage: pick('storage', 'capacity', 'memory_storage'),
    color: pick('color', 'colour', 'finish'),
    costPriceCents: toCents(pick('cost_price', 'costPrice', 'wholesale_price', 'cost')),
    retailPriceCents: toCents(pick('retail_price', 'retailPrice', 'price', 'msrp')),
    salePriceCents: saleRaw ? toCents(saleRaw) : null,
    currency: (pick('currency') || 'USD').toUpperCase().slice(0, 3),
    stock: stockNum,
    availability,
    shippingWeightGrams: Math.max(0, Math.round(Number(pick('shipping_weight_g', 'weight_g', 'weight') || 0) || 0)),
    warranty: pick('warranty', 'warranty_info'),
    shortDescription: pick('short_description', 'shortDescription', 'summary'),
    fullDescription: pick('full_description', 'fullDescription', 'description'),
    imageUrls,
    specs: raw.specs && typeof raw.specs === 'object' && !Array.isArray(raw.specs) ? raw.specs : {}
  };
}

function parseSimpleXmlProducts(xml: string): Record<string, string>[] {
  const items: Record<string, string>[] = [];
  const itemMatches = xml.matchAll(/<(?:product|item|offer)\b[^>]*>([\s\S]*?)<\/(?:product|item|offer)>/gi);
  for (const m of itemMatches) {
    const block = m[1];
    const obj: Record<string, string> = {};
    const fieldMatches = block.matchAll(/<([A-Za-z0-9_:-]+)>([\s\S]*?)<\/\1>/g);
    for (const fm of fieldMatches) {
      const val = fm[2].replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, '$1').trim();
      obj[fm[1]] = val;
    }
    if (Object.keys(obj).length > 0) items.push(obj);
  }
  return items;
}

export function parseSupplierFeed(format: 'json' | 'csv' | 'xml', content: string): SupplierFeedRecord[] {
  const trimmed = String(content || '').trim();
  if (!trimmed) return [];

  if (format === 'json') {
    const parsed = JSON.parse(trimmed);
    const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.products) ? parsed.products : Array.isArray(parsed?.items) ? parsed.items : [parsed];
    return arr.filter((x: unknown) => x && typeof x === 'object').map((x: Record<string, any>) => normalizeObject(x));
  }

  if (format === 'xml') {
    return parseSimpleXmlProducts(trimmed).map(normalizeObject);
  }

  // CSV / Excel CSV
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]);
  const out: SupplierFeedRecord[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = cols[idx] ?? '';
    });
    out.push(normalizeObject(row));
  }
  return out;
}
