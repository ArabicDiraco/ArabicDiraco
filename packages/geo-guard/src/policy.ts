import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { CountryDetector, countryDisplayName, normalizeCountryCode } from './countryDetector.js';

export interface GeoRedirectRule {
  id: string;
  match: string; // ISO-2 code (e.g. "SA") or region ("EUROPE", "AMERICA", "*")
  except?: string[];
  targetUrl: string;
  statusCode?: 302 | 307;
}

export interface GeoPolicyConfig {
  enabled: boolean;
  primaryCountry: string; // "AE"
  primaryCity: string; // "Dubai"
  /** Only these countries may register, sign up, submit listings, or activate services. */
  allowedRegisterCountries: string[];
  /** Regions completely blocked from viewing any Diraco site (e.g. "ASIA"). */
  blockedRegions: string[];
  /** Countries inside a blocked region that remain allowed (e.g. "AE" inside "ASIA"). */
  blockedRegionExceptions: string[];
  /** Specific ISO-2 countries completely blocked from viewing any Diraco site (e.g. IR, CN). */
  blockedCountries: string[];
  /** Optional CountryDetector redirect rules. */
  redirects: GeoRedirectRule[];
  /** Path prefixes restricted to allowedRegisterCountries. */
  registerPathPrefixes: string[];
  updatedAt: string;
}

export const DEFAULT_GEO_CONFIG: GeoPolicyConfig = {
  enabled: true,
  primaryCountry: 'AE',
  primaryCity: 'Dubai',
  allowedRegisterCountries: ['AE'],
  blockedRegions: ['ASIA'],
  blockedRegionExceptions: ['AE'],
  blockedCountries: ['IR', 'CN', 'KP', 'SY'],
  redirects: [],
  registerPathPrefixes: [
    '/register',
    '/signup',
    '/sign-up',
    '/auth/register',
    '/en/register',
    '/ar/register',
    '/submit',
    '/en/submit',
    '/ar/submit',
    '/activate',
    '/api/telebey/sims/activate',
    '/api/v1/auth/register'
  ],
  updatedAt: '2026-12-22T00:00:00.000Z'
};

/** Where the country rules are saved. */
export function geoConfigPath(): string {
  const envPath = process.env.DIRACO_GEO_CONFIG_PATH?.trim();
  if (envPath) return resolve(envPath);

  // Walk upward from cwd to locate monorepo root (contains pnpm-workspace.yaml)
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    if (existsSync(resolve(dir, 'pnpm-workspace.yaml'))) {
      return resolve(dir, '.data', 'geo-rules.json');
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return resolve(process.cwd(), '.data', 'geo-rules.json');
}

let cachedConfig: { value: GeoPolicyConfig; mtimeMs: number; checkedAt: number } | null = null;

function sanitizeCodeList(list: unknown, fallback: string[]): string[] {
  if (!Array.isArray(list)) return fallback;
  const out = new Set<string>();
  for (const item of list) {
    const clean = String(item ?? '').trim().toUpperCase();
    if (clean) out.add(clean === 'UK' ? 'GB' : clean);
  }
  return Array.from(out);
}

export function normalizeGeoConfig(raw: Partial<GeoPolicyConfig> | null | undefined): GeoPolicyConfig {
  const src = raw ?? {};
  return {
    enabled: src.enabled !== undefined ? Boolean(src.enabled) : DEFAULT_GEO_CONFIG.enabled,
    primaryCountry: normalizeCountryCode(src.primaryCountry) || DEFAULT_GEO_CONFIG.primaryCountry,
    primaryCity: String(src.primaryCity || DEFAULT_GEO_CONFIG.primaryCity).trim() || 'Dubai',
    allowedRegisterCountries: sanitizeCodeList(src.allowedRegisterCountries, DEFAULT_GEO_CONFIG.allowedRegisterCountries),
    blockedRegions: sanitizeCodeList(src.blockedRegions, DEFAULT_GEO_CONFIG.blockedRegions),
    blockedRegionExceptions: sanitizeCodeList(src.blockedRegionExceptions, DEFAULT_GEO_CONFIG.blockedRegionExceptions),
    blockedCountries: sanitizeCodeList(src.blockedCountries, DEFAULT_GEO_CONFIG.blockedCountries),
    redirects: Array.isArray(src.redirects)
      ? src.redirects
          .filter((r) => r && r.match && r.targetUrl)
          .map((r, i) => ({
            id: String(r.id || `redir-${i + 1}`),
            match: String(r.match).trim().toUpperCase(),
            except: Array.isArray(r.except) ? sanitizeCodeList(r.except, []) : [],
            targetUrl: String(r.targetUrl).trim(),
            statusCode: r.statusCode === 307 ? 307 : 302
          }))
      : DEFAULT_GEO_CONFIG.redirects,
    registerPathPrefixes:
      Array.isArray(src.registerPathPrefixes) && src.registerPathPrefixes.length > 0
        ? src.registerPathPrefixes.map((p) => String(p).trim()).filter(Boolean)
        : DEFAULT_GEO_CONFIG.registerPathPrefixes,
    updatedAt: String(src.updatedAt || new Date().toISOString())
  };
}

export function loadGeoConfig(): GeoPolicyConfig {
  const now = Date.now();
  if (cachedConfig && now - cachedConfig.checkedAt < 2_500) {
    return cachedConfig.value;
  }

  const filePath = geoConfigPath();
  try {
    if (!existsSync(filePath)) {
      mkdirSync(dirname(filePath), { recursive: true });
      writeFileSync(filePath, JSON.stringify(DEFAULT_GEO_CONFIG, null, 2), 'utf8');
      cachedConfig = { value: DEFAULT_GEO_CONFIG, mtimeMs: now, checkedAt: now };
      return DEFAULT_GEO_CONFIG;
    }
    const stat = statSync(filePath);
    if (cachedConfig && cachedConfig.mtimeMs === stat.mtimeMs) {
      cachedConfig.checkedAt = now;
      return cachedConfig.value;
    }
    const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as Partial<GeoPolicyConfig>;
    const normalized = normalizeGeoConfig(parsed);
    cachedConfig = { value: normalized, mtimeMs: stat.mtimeMs, checkedAt: now };
    return normalized;
  } catch {
    return DEFAULT_GEO_CONFIG;
  }
}

export function saveGeoConfig(input: Partial<GeoPolicyConfig>): GeoPolicyConfig {
  const current = loadGeoConfig();
  const next = normalizeGeoConfig({ ...current, ...input, updatedAt: new Date().toISOString() });
  const filePath = geoConfigPath();
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify(next, null, 2), 'utf8');
  cachedConfig = { value: next, mtimeMs: Date.now(), checkedAt: Date.now() };
  return next;
}

export interface GeoDecision {
  action: 'allow' | 'browse-only' | 'block-site' | 'block-register' | 'redirect';
  country: string;
  countryName: string;
  reason: string;
  redirectUrl?: string;
  statusCode?: number;
}

export function isRegistrationPath(pathname: string, method: string, prefixes: string[]): boolean {
  const lower = pathname.toLowerCase();
  for (const prefix of prefixes) {
    const p = prefix.toLowerCase();
    if (lower === p || lower.startsWith(`${p}/`)) {
      // Allow GET on /api/homenet/properties (public browsing), only block POST/PUT/PATCH
      if (lower.startsWith('/api/homenet/properties') && ['GET', 'HEAD'].includes(method)) {
        continue;
      }
      return true;
    }
  }
  // Also guard POST mutations creating accounts/listings/orders on non-UAE visitors
  if (method === 'POST' && (lower === '/api/homenet/properties' || lower === '/api/telebey/orders')) {
    return true;
  }
  return false;
}

export function evaluateGeoPolicy(
  countryCode: string,
  pathname: string,
  method: string,
  config: GeoPolicyConfig = loadGeoConfig()
): GeoDecision {
  const detector = new CountryDetector(countryCode);
  const cc = detector.getCountryCode();
  const countryName = countryDisplayName(cc);

  if (!config.enabled) {
    return { action: 'allow', country: cc, countryName, reason: 'Geo restrictions disabled.' };
  }

  // 1. CountryDetector Redirect Rules (only on GET/HEAD page navigations to avoid redirect loops)
  if (['GET', 'HEAD'].includes(method) && !pathname.startsWith('/api/')) {
    for (const rule of config.redirects) {
      if (detector.matches(rule.match, rule.except)) {
        return {
          action: 'redirect',
          country: cc,
          countryName,
          reason: `Matched redirect rule (${rule.match}).`,
          redirectUrl: rule.targetUrl,
          statusCode: rule.statusCode || 302
        };
      }
    }
  }

  // 2. Full Site Block (Iran, China, blocked Asia regions except Dubai/UAE)
  if (config.blockedCountries.includes(cc)) {
    return {
      action: 'block-site',
      country: cc,
      countryName,
      reason: `Arabic Diraco services are not available in ${countryName}.`,
      statusCode: 451
    };
  }

  for (const region of config.blockedRegions) {
    if (detector.matches(region, config.blockedRegionExceptions)) {
      return {
        action: 'block-site',
        country: cc,
        countryName,
        reason: `Arabic Diraco services are not available in ${countryName} (${region} region).`,
        statusCode: 451
      };
    }
  }

  // 3. Dubai / UAE Registration Focus
  const canRegister = config.allowedRegisterCountries.includes(cc);
  if (!canRegister) {
    if (isRegistrationPath(pathname, method, config.registerPathPrefixes)) {
      return {
        action: 'block-register',
        country: cc,
        countryName,
        reason: `Registration and service activation are currently available only in ${config.allowedRegisterCountries.map((c) => countryDisplayName(c)).join(', ')}.`,
        statusCode: 403
      };
    }
    return {
      action: 'browse-only',
      country: cc,
      countryName,
      reason: `Browsing permitted from ${countryName}; registration restricted to ${config.primaryCity} (${config.allowedRegisterCountries.join(', ')}).`
    };
  }

  return {
    action: 'allow',
    country: cc,
    countryName,
    reason: `Full access granted for ${countryName}.`
  };
}
