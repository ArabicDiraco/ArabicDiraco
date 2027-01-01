/**
 * TechSpecs API Connector (https://techspecs.io)
 * Requires legitimate API credentials (TECHSPECS_API_ID + TECHSPECS_API_KEY)
 * configured in Admin -> Data Sources or environment variables.
 * Never fabricates credentials or mock device records.
 */

export interface TechSpecsConfig {
  apiId?: string;
  apiKey?: string;
  baseUrl?: string;
}

export interface TechSpecsProduct {
  source: 'techspecs';
  sourceProductId: string;
  brand: string;
  name: string;
  model: string;
  category: string;
  releaseDate: string;
  images: string[];
  specs: Array<{ groupName: string; name: string; value: string; unit: string }>;
}

const DEFAULT_BASE = 'https://api.techspecs.io/v4';

export function techSpecsConfigured(cfg: TechSpecsConfig = {}): boolean {
  const apiId = (cfg.apiId || process.env.TECHSPECS_API_ID || '').trim();
  const apiKey = (cfg.apiKey || process.env.TECHSPECS_API_KEY || '').trim();
  return Boolean(apiId && apiKey);
}

export async function searchTechSpecs(
  query: string,
  cfg: TechSpecsConfig = {}
): Promise<{ ok: true; items: TechSpecsProduct[] } | { ok: false; status: number; error: string; credentialsRequired?: boolean }> {
  const apiId = (cfg.apiId || process.env.TECHSPECS_API_ID || '').trim();
  const apiKey = (cfg.apiKey || process.env.TECHSPECS_API_KEY || '').trim();
  if (!apiId || !apiKey) {
    return {
      ok: false,
      status: 401,
      credentialsRequired: true,
      error: 'TechSpecs API credentials required (set TECHSPECS_API_ID and TECHSPECS_API_KEY in Data Sources or .env).'
    };
  }

  const base = (cfg.baseUrl || process.env.TECHSPECS_API_BASE || DEFAULT_BASE).replace(/\/+$/, '');
  const res = await fetch(`${base}/product/search?query=${encodeURIComponent(query.trim())}`, {
    headers: {
      Accept: 'application/json',
      'x-api-id': apiId,
      'x-api-key': apiKey
    },
    signal: AbortSignal.timeout(15_000)
  });

  const payload = (await res.json().catch(() => null)) as Record<string, any> | null;
  if (!res.ok) {
    return { ok: false, status: res.status, error: String(payload?.message || payload?.error || `TechSpecs HTTP ${res.status}`) };
  }

  const rawItems: any[] = Array.isArray(payload?.data?.items) ? payload.data.items : Array.isArray(payload?.data) ? payload.data : [];
  const items: TechSpecsProduct[] = rawItems.map((it) => {
    const prod = it?.product ?? it ?? {};
    const specs: Array<{ groupName: string; name: string; value: string; unit: string }> = [];
    for (const [k, v] of Object.entries(prod)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        for (const [sk, sv] of Object.entries(v as Record<string, unknown>)) {
          if (sv !== null && sv !== undefined && String(sv).trim()) {
            specs.push({ groupName: k, name: sk, value: String(sv).trim(), unit: '' });
          }
        }
      }
    }
    return {
      source: 'techspecs',
      sourceProductId: String(prod.id || prod._id || ''),
      brand: String(prod.brand || '').trim(),
      name: String(prod.model || prod.name || '').trim(),
      model: String(prod.model || '').trim(),
      category: String(prod.category || '').trim(),
      releaseDate: String(prod.release_date || ''),
      images: [prod.image, prod.thumbnail].filter((x): x is string => typeof x === 'string' && x.startsWith('http')),
      specs
    };
  });

  return { ok: true, items };
}

export async function testTechSpecsConnection(cfg: TechSpecsConfig = {}): Promise<{ ok: boolean; status: number; message: string; credentialsRequired?: boolean }> {
  const result = await searchTechSpecs('iPhone 16 Pro', cfg);
  if (result.ok) {
    return { ok: true, status: 200, message: `Connected to TechSpecs API (${result.items.length} matches returned).` };
  }
  return { ok: false, status: result.status, message: result.error, credentialsRequired: result.credentialsRequired };
}
