/**
 * Open Icecat / Full Icecat Product Data Connector
 * Inspired by IcecatNV/magento-extension (MIT) and cralcubo/icecat-importer,
 * modernized for Node 22 native fetch + Icecat Live JSON API v1.
 *
 * Official docs: https://icecat.biz/en/menu/partners/index.html
 * Live JSON API: https://live.icecat.biz/api
 *
 * Uses UserName=openIcecat-live for legally open Open Icecat sponsoring brands
 * or a configured licensed Icecat username + optional api_token from encrypted vault.
 */

export interface IcecatConfig {
  username?: string;
  apiToken?: string;
  language?: string;
  timeoutMs?: number;
}

export interface NormalizedIcecatSpec {
  groupName: string;
  name: string;
  value: string;
  unit: string;
}

export interface NormalizedIcecatImage {
  sourceUrl: string;
  thumbUrl: string;
  width: number;
  height: number;
  isMain: boolean;
  angle: string;
  license: string;
  attribution: string;
}

export interface NormalizedIcecatProduct {
  source: 'open_icecat' | 'icecat_full';
  sourceProductId: string;
  sourceUrl: string;
  brand: string;
  manufacturer: string;
  name: string;
  model: string;
  productFamily: string;
  mpn: string;
  gtins: string[];
  icecatCategory: string;
  shortDescription: string;
  fullDescription: string;
  warranty: string;
  releaseDate: string;
  language: string;
  images: NormalizedIcecatImage[];
  specs: NormalizedIcecatSpec[];
  flatSpecs: Record<string, string>;
}

const ICECAT_LIVE_BASE = 'https://live.icecat.biz/api';

function stripHtml(html: string): string {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchWithRetry(url: string, headers: Record<string, string>, timeoutMs = 15_000, retries = 2): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
      if (res.status === 429 || res.status >= 500) {
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
          continue;
        }
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  throw lastErr ?? new Error('Icecat request failed');
}

function pickSpec(specs: NormalizedIcecatSpec[], patterns: RegExp[]): string {
  for (const pat of patterns) {
    const found = specs.find((s) => pat.test(s.name) && s.value);
    if (found) return found.unit && !found.value.includes(found.unit) ? `${found.value} ${found.unit}`.trim() : found.value;
  }
  return '';
}

export async function fetchIcecatProduct(
  query: { gtin?: string; brand?: string; productCode?: string; icecatId?: string; language?: string },
  cfg: IcecatConfig = {}
): Promise<{ ok: true; product: NormalizedIcecatProduct } | { ok: false; status: number; error: string }> {
  const username = (cfg.username || process.env.ICECAT_USERNAME || 'openIcecat-live').trim();
  const apiToken = (cfg.apiToken || process.env.ICECAT_API_TOKEN || '').trim();
  const language = (query.language || cfg.language || 'en').trim().toLowerCase();

  const params = new URLSearchParams({ UserName: username, Language: language });
  if (query.gtin) params.set('GTIN', query.gtin.trim());
  else if (query.icecatId) params.set('icecat_id', query.icecatId.trim());
  else if (query.brand && query.productCode) {
    params.set('Brand', query.brand.trim());
    params.set('ProductCode', query.productCode.trim());
  } else {
    return { ok: false, status: 400, error: 'Provide either GTIN, icecatId, or Brand + ProductCode.' };
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'TelebeyCatalogEngine/1.0 (+https://telebey.com)'
  };
  if (apiToken) headers['api-token'] = apiToken;

  const url = `${ICECAT_LIVE_BASE}?${params.toString()}`;
  const res = await fetchWithRetry(url, headers, cfg.timeoutMs ?? 15_000);
  const payload = (await res.json().catch(() => null)) as Record<string, any> | null;

  if (!res.ok || !payload?.data?.GeneralInfo) {
    return {
      ok: false,
      status: res.status,
      error: String(payload?.Message || payload?.Error || `Icecat HTTP ${res.status}`)
    };
  }

  const d = payload.data;
  const g = d.GeneralInfo;
  const gtins: string[] = Array.isArray(g.GTIN)
    ? g.GTIN.map((x: unknown) => String(x || '').trim()).filter(Boolean)
    : g.GTIN
      ? [String(g.GTIN).trim()]
      : [];

  const specs: NormalizedIcecatSpec[] = [];
  if (Array.isArray(d.FeaturesGroups)) {
    for (const grp of d.FeaturesGroups) {
      const groupName = String(grp?.FeatureGroup?.Name?.Value || 'General').trim();
      const features = Array.isArray(grp?.Features) ? grp.Features : [];
      for (const f of features) {
        const name = String(f?.Feature?.Name?.Value || '').trim();
        const value = String(f?.PresentationValue || f?.Value || '').trim();
        const unit = String(f?.Feature?.Measure?.Signs?._ || '').trim();
        if (name && value) specs.push({ groupName, name, value, unit });
      }
    }
  }

  const images: NormalizedIcecatImage[] = [];
  const seenUrls = new Set<string>();
  const pushImg = (sourceUrl: string, thumbUrl: string, width: number, height: number, isMain: boolean, angle: string) => {
    if (!sourceUrl || seenUrls.has(sourceUrl)) return;
    seenUrls.add(sourceUrl);
    images.push({
      sourceUrl,
      thumbUrl: thumbUrl || sourceUrl,
      width: Number(width) || 0,
      height: Number(height) || 0,
      isMain,
      angle,
      license: username === 'openIcecat-live' ? 'Open Icecat Sponsoring Brand License' : 'Icecat Licensed Feed',
      attribution: `Icecat (${String(g.Brand || 'Official Brand')})`
    });
  };

  if (d.Image?.HighPic) {
    pushImg(d.Image.HighPic, d.Image.ThumbPic || d.Image.LowPic || '', d.Image.HighPicWidth, d.Image.HighPicHeight, true, 'main');
  }
  if (Array.isArray(d.Gallery)) {
    d.Gallery.forEach((item: any, idx: number) => {
      const pic = item?.Pic500x500 || item?.Pic || item?.HighPic || '';
      const best = item?.Pic || item?.HighPic || pic;
      if (best) {
        pushImg(best, item?.ThumbPic || item?.LowPic || pic, item?.PicWidth, item?.PicHeight, Boolean(item?.IsMain === 'Y'), idx === 0 ? 'front' : `angle-${idx + 1}`);
      }
    });
  }

  const flatSpecs: Record<string, string> = {
    displaySize: pickSpec(specs, [/^display diagonal$/i, /screen size/i]),
    resolution: pickSpec(specs, [/^display resolution$/i, /resolution/i]),
    processor: pickSpec(specs, [/^processor model$/i, /^processor family$/i, /chipset/i]),
    ram: pickSpec(specs, [/^ram capacity$/i, /^internal memory$/i]),
    storage: pickSpec(specs, [/^internal storage capacity$/i, /^total storage capacity$/i]),
    camera: pickSpec(specs, [/^rear camera resolution/i, /^main camera/i]),
    battery: pickSpec(specs, [/^battery capacity$/i, /battery life/i]),
    connectivity: pickSpec(specs, [/^mobile network generation$/i, /^connectivity technology$/i, /wi-fi standards/i]),
    bluetooth: pickSpec(specs, [/^bluetooth version$/i, /^bluetooth$/i]),
    wifi: pickSpec(specs, [/^top wi-fi standard$/i, /^wi-fi standards$/i, /^wi-fi$/i]),
    os: pickSpec(specs, [/^operating system installed$/i, /^platform$/i]),
    dimensions: [pickSpec(specs, [/^width$/i]), pickSpec(specs, [/^depth$/i]), pickSpec(specs, [/^height$/i])].filter(Boolean).join(' × '),
    weight: pickSpec(specs, [/^weight$/i]),
    color: pickSpec(specs, [/^product colour$/i, /^colour name$/i, /^color$/i]),
    materials: pickSpec(specs, [/^housing material$/i, /^material$/i])
  };

  const shortDesc = stripHtml(g.SummaryDescription?.ShortSummaryDescription || g.Description?.ShortDesc || '');
  const longDesc = stripHtml(g.Description?.LongDesc || g.SummaryDescription?.LongSummaryDescription || shortDesc);

  return {
    ok: true,
    product: {
      source: username === 'openIcecat-live' ? 'open_icecat' : 'icecat_full',
      sourceProductId: String(g.IcecatId || ''),
      sourceUrl: String(g.Description?.URL || `https://icecat.biz/p/${encodeURIComponent(String(g.Brand || ''))}/${encodeURIComponent(String(g.BrandPartCode || ''))}-${g.IcecatId}.html`),
      brand: String(g.Brand || '').trim(),
      manufacturer: String(g.Brand || '').trim(),
      name: String(g.Title || g.ProductName || '').trim(),
      model: String(g.ProductName || g.BrandPartCode || '').trim(),
      productFamily: String(g.ProductFamily?.Value || '').trim(),
      mpn: String(g.BrandPartCode || '').trim(),
      gtins,
      icecatCategory: String(g.Category?.Name?.Value || '').trim(),
      shortDescription: shortDesc.slice(0, 500),
      fullDescription: longDesc.slice(0, 6000),
      warranty: stripHtml(g.Description?.WarrantyInfo || ''),
      releaseDate: String(g.ReleaseDate || ''),
      language,
      images,
      specs,
      flatSpecs
    }
  };
}

export async function testIcecatConnection(cfg: IcecatConfig = {}): Promise<{ ok: boolean; status: number; message: string; sampleTitle?: string }> {
  const probe = await fetchIcecatProduct({ brand: 'Samsung', productCode: 'SM-S928BZKGEUB', language: 'en' }, cfg);
  if (probe.ok) {
    return {
      ok: true,
      status: 200,
      message: `Connected to Icecat (${probe.product.source}) — verified live response.`,
      sampleTitle: probe.product.name
    };
  }
  return { ok: false, status: probe.status, message: probe.error };
}
