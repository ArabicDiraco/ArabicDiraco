/**
 * TypeScript port of CodeCanyon "Country Detect & Redirect" (CountryDetector.class.php)
 * enhanced with modern Edge/CDN geo headers, IP lookup caching, and dev preview support.
 */

export const REGIONS: Record<string, readonly string[]> = {
  BALKANS: ['AL', 'BA', 'HR', 'RS', 'ME', 'BG', 'MK', 'GR'],
  EUROPE: [
    'AL', 'AD', 'AM', 'AT', 'AZ', 'BY', 'BE', 'BA', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE',
    'FI', 'FR', 'GE', 'DE', 'GR', 'HU', 'IS', 'IE', 'IT', 'KZ', 'LV', 'LI', 'LT', 'LU',
    'MK', 'MT', 'MD', 'MC', 'ME', 'NL', 'NO', 'PL', 'PT', 'RO', 'RU', 'SM', 'RS', 'SI',
    'ES', 'SE', 'CH', 'TR', 'UA', 'GB', 'UK', 'VA'
  ],
  GCC: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM'],
  MIDDLEEAST: ['TR', 'BH', 'KW', 'OM', 'QA', 'SA', 'AE', 'YE', 'PS', 'IQ', 'IL', 'JO', 'LB', 'SY', 'IR', 'CY', 'EG'],
  ASIA: [
    'AF', 'AM', 'AZ', 'BH', 'BD', 'BN', 'BT', 'IO', 'KH', 'CN', 'CX', 'CC', 'GE', 'HK',
    'IN', 'ID', 'IR', 'IQ', 'IL', 'JP', 'JO', 'KZ', 'KP', 'KR', 'KW', 'KG', 'LA', 'LB',
    'MO', 'MY', 'MV', 'MN', 'MM', 'NP', 'OM', 'PK', 'PS', 'PH', 'QA', 'RU', 'SA', 'SG',
    'LK', 'SY', 'TW', 'TJ', 'TH', 'TL', 'AE', 'UZ', 'VN', 'YE'
  ],
  AMERICA: [
    'US', 'CA', 'BZ', 'CR', 'SV', 'GT', 'HN', 'NI', 'PA', 'MX', 'HT', 'CU',
    'AR', 'BO', 'BR', 'CL', 'CO', 'EC', 'FK', 'GF', 'GY', 'PY', 'PE', 'SR', 'UY', 'VE'
  ],
  NORTHAMERICA: ['US', 'CA', 'MX'],
  SOUTHAMERICA: ['AR', 'BO', 'BR', 'CL', 'CO', 'EC', 'FK', 'GF', 'GY', 'PY', 'PE', 'SR', 'UY', 'VE'],
  CENTRALAMERICA: ['BZ', 'CR', 'SV', 'GT', 'HN', 'NI', 'PA', 'MX', 'HT', 'CU'],
  CARIBBEAN: [
    'AI', 'AG', 'AW', 'BS', 'BB', 'VG', 'KY', 'CU', 'DM', 'DO', 'GD', 'GP',
    'HT', 'JM', 'MQ', 'MS', 'PR', 'KN', 'LC', 'VC', 'TT', 'TC', 'VI'
  ]
};

const REGION_ALIASES: Record<string, string> = {
  BALKAN: 'BALKANS',
  'MIDDLE EAST': 'MIDDLEEAST',
  'NORTH AMERICA': 'NORTHAMERICA',
  'SOUTH AMERICA': 'SOUTHAMERICA',
  'LATIN AMERICA': 'SOUTHAMERICA',
  'CENTRAL AMERICA': 'CENTRALAMERICA',
  'UNITED STATES': 'NORTHAMERICA'
};

export const COUNTRY_NAMES: Record<string, string> = {
  AE: 'United Arab Emirates (Dubai)',
  AF: 'Afghanistan',
  AM: 'Armenia',
  AU: 'Australia',
  AZ: 'Azerbaijan',
  BD: 'Bangladesh',
  BE: 'Belgium',
  BH: 'Bahrain',
  BR: 'Brazil',
  BY: 'Belarus',
  CA: 'Canada',
  CH: 'Switzerland',
  CN: 'China',
  DE: 'Germany',
  EG: 'Egypt',
  ES: 'Spain',
  FR: 'France',
  GB: 'United Kingdom',
  HK: 'Hong Kong',
  ID: 'Indonesia',
  IE: 'Ireland',
  IL: 'Israel',
  IN: 'India',
  IQ: 'Iraq',
  IR: 'Iran',
  IT: 'Italy',
  JO: 'Jordan',
  JP: 'Japan',
  KH: 'Cambodia',
  KP: 'North Korea',
  KR: 'South Korea',
  KW: 'Kuwait',
  KZ: 'Kazakhstan',
  LA: 'Laos',
  LB: 'Lebanon',
  LK: 'Sri Lanka',
  MM: 'Myanmar',
  MN: 'Mongolia',
  MO: 'Macau',
  MY: 'Malaysia',
  NL: 'Netherlands',
  NP: 'Nepal',
  OM: 'Oman',
  PH: 'Philippines',
  PK: 'Pakistan',
  PL: 'Poland',
  PS: 'Palestine',
  QA: 'Qatar',
  RU: 'Russia',
  SA: 'Saudi Arabia',
  SE: 'Sweden',
  SG: 'Singapore',
  SY: 'Syria',
  TH: 'Thailand',
  TR: 'Turkey',
  TW: 'Taiwan',
  UA: 'Ukraine',
  UK: 'United Kingdom',
  US: 'United States',
  UZ: 'Uzbekistan',
  VN: 'Vietnam',
  YE: 'Yemen'
};

export function normalizeCountryCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const clean = raw.trim().toUpperCase();
  if (clean === 'UK') return 'GB';
  if (/^[A-Z]{2}$/.test(clean) && clean !== 'XX' && clean !== 'T1') return clean;
  return null;
}

export function countryDisplayName(code: string): string {
  const upper = code.toUpperCase();
  return COUNTRY_NAMES[upper] || upper;
}

/** Expand a country code, region name (e.g. "ASIA"), or array into uppercase ISO-2 codes. */
export function expandTargets(target: string | readonly string[]): string[] {
  const list = Array.isArray(target) ? target : [target];
  const out = new Set<string>();
  for (const item of list) {
    const key = String(item).trim().toUpperCase();
    if (!key) continue;
    const regionKey = REGION_ALIASES[key] || key;
    if (REGIONS[regionKey]) {
      for (const cc of REGIONS[regionKey]) out.add(cc === 'UK' ? 'GB' : cc);
    } else if (/^[A-Z]{2}$/.test(key)) {
      out.add(key === 'UK' ? 'GB' : key);
    }
  }
  return Array.from(out);
}

/**
 * Matches a detected country against a country code, region name, array, or "*" / "INTERNATIONAL",
 * honoring any `except` exclusions (identical semantics to CodeCanyon CountryDetector).
 */
export function countryMatches(
  currentCountry: string,
  target: string | readonly string[],
  except?: string | readonly string[] | null
): boolean {
  const cc = normalizeCountryCode(currentCountry);
  if (!cc) return false;

  if (except) {
    const excluded = expandTargets(except);
    if (excluded.includes(cc)) return false;
  }

  if (typeof target === 'string') {
    const upper = target.trim().toUpperCase();
    if (upper === '*' || upper === 'INTERNATIONAL') return true;
  }

  return expandTargets(target).includes(cc);
}

export class CountryDetector {
  readonly countryCode: string;

  constructor(countryCode: string) {
    this.countryCode = normalizeCountryCode(countryCode) || 'AE';
  }

  getCountryCode(): string {
    return this.countryCode;
  }

  is(code: string): boolean {
    return this.countryCode === (normalizeCountryCode(code) || code.toUpperCase());
  }

  matches(target: string | readonly string[], except?: string | readonly string[] | null): boolean {
    return countryMatches(this.countryCode, target, except);
  }
}

// ─── Client IP & Geo Lookup ─────────────────────────────────────────────────

const IP_CACHE = new Map<string, { code: string; expiresAt: number }>();
const CACHE_TTL_MS = 60 * 60 * 1000;

function isPrivateOrLocalIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, '').trim();
  if (!clean || clean === '::1' || clean === 'localhost') return true;
  if (clean.startsWith('127.') || clean.startsWith('10.') || clean.startsWith('192.168.')) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(clean)) return true;
  if (clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80:')) return true;
  return false;
}

function extractClientIp(headers: Headers, fallbackIp?: string | null): string {
  const xff = headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get('cf-connecting-ip') || headers.get('x-real-ip') || fallbackIp || '';
  return realIp.trim();
}

export interface DetectResult {
  country: string;
  source: 'preview' | 'host' | 'header' | 'ip-lookup' | 'local-default';
  ip: string;
}

export async function detectVisitorCountry(
  headers: Headers,
  url: URL,
  options?: {
    fallbackIp?: string | null;
    defaultCountry?: string;
    allowPreview?: boolean;
    /** What the hosting company says; null when it can't tell. Then nobody else is asked, and headers are not believed. */
    hostCountry?: string | null;
  }
): Promise<DetectResult> {
  const defaultCountry = normalizeCountryCode(options?.defaultCountry) || 'AE';
  const allowPreview =
    options?.allowPreview ??
    (process.env.NODE_ENV !== 'production' || process.env.GEO_ALLOW_PREVIEW === '1');

  // 1. Preview / testing override (?geo_test=IR or header x-geo-test: CN) in dev or preview mode
  if (allowPreview) {
    const override = normalizeCountryCode(url.searchParams.get('geo_test') || headers.get('x-geo-test'));
    if (override) {
      return { country: override, source: 'preview', ip: 'preview' };
    }
  }

  if (options?.hostCountry !== undefined) {
    const country = normalizeCountryCode(options.hostCountry);
    return { country: country ?? defaultCountry, source: country ? 'host' : 'local-default', ip: extractClientIp(headers, options.fallbackIp) };
  }

  // 2. Standard CDN / Reverse Proxy Geo headers (Cloudflare, Vercel, CloudFront, Fly, Nginx)
  const headerCandidates = [
    'cf-ipcountry',
    'x-vercel-ip-country',
    'cloudfront-viewer-country',
    'fly-client-country',
    'x-country-code',
    'x-geo-country'
  ];
  for (const h of headerCandidates) {
    const cc = normalizeCountryCode(headers.get(h));
    if (cc) {
      return { country: cc, source: 'header', ip: extractClientIp(headers, options?.fallbackIp) };
    }
  }

  // 3. IP lookup with cache; private/localhost defaults to Dubai (AE)
  const ip = extractClientIp(headers, options?.fallbackIp);
  if (isPrivateOrLocalIp(ip)) {
    return { country: defaultCountry, source: 'local-default', ip: ip || '127.0.0.1' };
  }

  const now = Date.now();
  const cached = IP_CACHE.get(ip);
  if (cached && cached.expiresAt > now) {
    return { country: cached.code, source: 'ip-lookup', ip };
  }

  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country_code`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(1_200)
    });
    if (res.ok) {
      const data = (await res.json()) as { success?: boolean; country_code?: string };
      const cc = data.success ? normalizeCountryCode(data.country_code) : null;
      if (cc) {
        if (IP_CACHE.size > 5000) IP_CACHE.clear();
        IP_CACHE.set(ip, { code: cc, expiresAt: now + CACHE_TTL_MS });
        return { country: cc, source: 'ip-lookup', ip };
      }
    }
  } catch {
    // Do not block requests if the external GeoIP provider times out
  }

  return { country: defaultCountry, source: 'local-default', ip };
}
