import { cached, invalidateCache } from '../fastCache';
import { getDb } from '../telebeyStore';

/**
 * Configurable Global Multi-Country Market Engine (Next Level 04 — Section 12).
 * Avoids hardcoding country-specific business rules into the backend.
 * Initial launch market: Saudi Arabia (SA), expansion-ready for AE, NL, BE, EU, and International.
 */

export type MarketLaunchStage = 'primary_launch' | 'expansion_ready' | 'beta' | 'planned';

export interface MarketConfig {
  countryCode: string; // ISO-3166-1 alpha-2 or 'EU' / 'INTL'
  name: string;
  region: 'GCC' | 'Europe' | 'Global';
  currency: 'SAR' | 'AED' | 'EUR' | 'USD';
  fxRateFromUsd: number; // e.g., 3.75 SAR per 1 USD
  vatRatePct: number; // e.g., 15 for KSA ZATCA, 5 for UAE, 21 for NL/BE
  languages: string[];
  defaultLanguage: string;
  enabled: boolean;
  launchStage: MarketLaunchStage;
  preferredProviders: string[];
  regulatory: {
    authority: string;
    kycRequiredForLocalNumbers: boolean;
    dataProtectionFramework: string;
    legalVerificationStatus: 'pending_legal_review' | 'counsel_verified';
    notes: string;
  };
  updatedAt: string;
}

const DEFAULT_MARKETS: Omit<MarketConfig, 'updatedAt'>[] = [
  {
    countryCode: 'SA',
    name: 'Saudi Arabia',
    region: 'GCC',
    currency: 'SAR',
    fxRateFromUsd: 3.75,
    vatRatePct: 15,
    languages: ['ar', 'en'],
    defaultLanguage: 'ar',
    enabled: true,
    launchStage: 'primary_launch',
    preferredProviders: ['firsty', 'zetexa', 'miragetel', 'telnyx'],
    regulatory: {
      authority: 'CST (Communications, Space & Technology Commission)',
      kycRequiredForLocalNumbers: true,
      dataProtectionFramework: 'Saudi PDPL & ZATCA e-Invoicing',
      legalVerificationStatus: 'pending_legal_review',
      notes: 'Travel data eSIM resale vs local MSISDN licensing requires formal CST & PDPL legal sign-off before commercial launch.'
    }
  },
  {
    countryCode: 'AE',
    name: 'United Arab Emirates',
    region: 'GCC',
    currency: 'AED',
    fxRateFromUsd: 3.6725,
    vatRatePct: 5,
    languages: ['en', 'ar'],
    defaultLanguage: 'en',
    enabled: true,
    launchStage: 'expansion_ready',
    preferredProviders: ['firsty', 'miragetel', 'zetexa', 'sudarva'],
    regulatory: {
      authority: 'TDRA (Telecommunications and Digital Government Regulatory Authority)',
      kycRequiredForLocalNumbers: true,
      dataProtectionFramework: 'UAE Federal Decree-Law No. 45 (PDPL)',
      legalVerificationStatus: 'pending_legal_review',
      notes: 'Custom SPN TELEBEY requires real Dubai eSIM verification on du & Etisalat (iPhone + Android) and TDRA compliance review.'
    }
  },
  {
    countryCode: 'NL',
    name: 'Netherlands',
    region: 'Europe',
    currency: 'EUR',
    fxRateFromUsd: 0.92,
    vatRatePct: 21,
    languages: ['nl', 'en'],
    defaultLanguage: 'nl',
    enabled: true,
    launchStage: 'expansion_ready',
    preferredProviders: ['firsty', 'telnyx', 'miragetel'],
    regulatory: {
      authority: 'ACM (Authority for Consumers & Markets)',
      kycRequiredForLocalNumbers: false,
      dataProtectionFramework: 'EU GDPR & Dutch Telecommunications Act',
      legalVerificationStatus: 'pending_legal_review',
      notes: 'EU roaming transparency, consumer withdrawal notice, and GDPR DPA verification required prior to local EU launch.'
    }
  },
  {
    countryCode: 'BE',
    name: 'Belgium',
    region: 'Europe',
    currency: 'EUR',
    fxRateFromUsd: 0.92,
    vatRatePct: 21,
    languages: ['nl', 'fr', 'en'],
    defaultLanguage: 'nl',
    enabled: true,
    launchStage: 'expansion_ready',
    preferredProviders: ['firsty', 'telnyx', 'miragetel'],
    regulatory: {
      authority: 'BIPT (Belgian Institute for Postal Services and Telecommunications)',
      kycRequiredForLocalNumbers: true,
      dataProtectionFramework: 'EU GDPR & Belgian Prepaid SIM ID Decree',
      legalVerificationStatus: 'pending_legal_review',
      notes: 'Belgian prepaid SIM identification rules apply to local Belgian numbers; requires BIPT legal confirmation.'
    }
  },
  {
    countryCode: 'EU',
    name: 'European Union (Regional)',
    region: 'Europe',
    currency: 'EUR',
    fxRateFromUsd: 0.92,
    vatRatePct: 20,
    languages: ['en', 'nl', 'fr'],
    defaultLanguage: 'en',
    enabled: true,
    launchStage: 'expansion_ready',
    preferredProviders: ['firsty', 'telnyx', 'zetexa'],
    regulatory: {
      authority: 'BEREC / National Regulatory Authorities',
      kycRequiredForLocalNumbers: false,
      dataProtectionFramework: 'EU GDPR & VAT OSS',
      legalVerificationStatus: 'pending_legal_review',
      notes: 'Cross-border EU VAT OSS destination-country tax rules require tax advisor confirmation.'
    }
  },
  {
    countryCode: 'INTL',
    name: 'International / Travel Global',
    region: 'Global',
    currency: 'USD',
    fxRateFromUsd: 1,
    vatRatePct: 0,
    languages: ['en', 'ar', 'nl', 'fr'],
    defaultLanguage: 'en',
    enabled: true,
    launchStage: 'expansion_ready',
    preferredProviders: ['firsty', 'zetexa', 'miragetel', 'telnyx', 'sudarva'],
    regulatory: {
      authority: 'Multi-jurisdiction Wholesale Roaming Agreements',
      kycRequiredForLocalNumbers: false,
      dataProtectionFramework: 'Baseline GDPR-aligned Data Minimization',
      legalVerificationStatus: 'pending_legal_review',
      notes: 'Subject to sanctions screening and geo-guard restricted territory rules.'
    }
  }
];

let ready: Promise<unknown> | null = null;

async function ensureMarketsTable() {
  const db = await getDb();
  ready ??= (async () => {
    await db.execute(`CREATE TABLE IF NOT EXISTS telebey_markets (
      country_code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      region TEXT NOT NULL,
      currency TEXT NOT NULL,
      fx_rate_from_usd REAL NOT NULL,
      vat_rate_pct REAL NOT NULL,
      languages_json TEXT NOT NULL,
      default_language TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      launch_stage TEXT NOT NULL DEFAULT 'expansion_ready',
      preferred_providers_json TEXT NOT NULL DEFAULT '[]',
      regulatory_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL
    )`);
    const existing = await db.execute('SELECT COUNT(*) AS c FROM telebey_markets');
    if (Number(existing.rows[0]?.c ?? 0) === 0) {
      const now = new Date().toISOString();
      await db.batch(
        DEFAULT_MARKETS.map((m) => ({
          sql: `INSERT OR IGNORE INTO telebey_markets
            (country_code, name, region, currency, fx_rate_from_usd, vat_rate_pct, languages_json, default_language, enabled, launch_stage, preferred_providers_json, regulatory_json, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            m.countryCode,
            m.name,
            m.region,
            m.currency,
            m.fxRateFromUsd,
            m.vatRatePct,
            JSON.stringify(m.languages),
            m.defaultLanguage,
            m.enabled ? 1 : 0,
            m.launchStage,
            JSON.stringify(m.preferredProviders),
            JSON.stringify(m.regulatory),
            now
          ]
        })),
        'write'
      );
    }
  })().catch((err) => {
    ready = null;
    throw err;
  });
  await ready;
  return db;
}

function mapRow(r: Record<string, unknown>): MarketConfig {
  return {
    countryCode: String(r.country_code),
    name: String(r.name),
    region: String(r.region) as MarketConfig['region'],
    currency: String(r.currency) as MarketConfig['currency'],
    fxRateFromUsd: Number(r.fx_rate_from_usd),
    vatRatePct: Number(r.vat_rate_pct),
    languages: JSON.parse(String(r.languages_json ?? '["en"]')) as string[],
    defaultLanguage: String(r.default_language ?? 'en'),
    enabled: Boolean(r.enabled),
    launchStage: String(r.launch_stage) as MarketLaunchStage,
    preferredProviders: JSON.parse(String(r.preferred_providers_json ?? '[]')) as string[],
    regulatory: JSON.parse(String(r.regulatory_json ?? '{}')) as MarketConfig['regulatory'],
    updatedAt: String(r.updated_at)
  };
}

export async function listMarkets(onlyEnabled = false): Promise<MarketConfig[]> {
  return cached(`global:markets:${onlyEnabled ? 'enabled' : 'all'}`, 30_000, async () => {
    const db = await ensureMarketsTable();
    const sql = onlyEnabled
      ? 'SELECT * FROM telebey_markets WHERE enabled = 1 ORDER BY CASE launch_stage WHEN \'primary_launch\' THEN 0 WHEN \'expansion_ready\' THEN 1 ELSE 2 END, country_code ASC'
      : 'SELECT * FROM telebey_markets ORDER BY CASE launch_stage WHEN \'primary_launch\' THEN 0 WHEN \'expansion_ready\' THEN 1 ELSE 2 END, country_code ASC';
    const res = await db.execute(sql);
    return res.rows.map((r) => mapRow(r as Record<string, unknown>));
  });
}

export async function getMarket(countryCode?: string | null): Promise<MarketConfig> {
  const code = String(countryCode ?? 'INTL').trim().toUpperCase();
  const all = await listMarkets(false);
  return all.find((m) => m.countryCode === code) ?? all.find((m) => m.countryCode === 'INTL') ?? all[0];
}

export async function upsertMarket(input: Partial<MarketConfig> & { countryCode: string }): Promise<MarketConfig> {
  const db = await ensureMarketsTable();
  const code = input.countryCode.trim().toUpperCase().slice(0, 8);
  const existing = (await listMarkets(false)).find((m) => m.countryCode === code);
  const now = new Date().toISOString();

  const merged: MarketConfig = {
    countryCode: code,
    name: input.name ?? existing?.name ?? code,
    region: input.region ?? existing?.region ?? 'Global',
    currency: input.currency ?? existing?.currency ?? 'USD',
    fxRateFromUsd: input.fxRateFromUsd ?? existing?.fxRateFromUsd ?? 1,
    vatRatePct: input.vatRatePct ?? existing?.vatRatePct ?? 0,
    languages: input.languages ?? existing?.languages ?? ['en'],
    defaultLanguage: input.defaultLanguage ?? existing?.defaultLanguage ?? 'en',
    enabled: input.enabled ?? existing?.enabled ?? true,
    launchStage: input.launchStage ?? existing?.launchStage ?? 'expansion_ready',
    preferredProviders: input.preferredProviders ?? existing?.preferredProviders ?? ['firsty'],
    regulatory: input.regulatory ?? existing?.regulatory ?? {
      authority: 'Local Telecom Regulator',
      kycRequiredForLocalNumbers: true,
      dataProtectionFramework: 'Applicable Local Data Protection Law',
      legalVerificationStatus: 'pending_legal_review',
      notes: 'Requires legal verification before launch.'
    },
    updatedAt: now
  };

  await db.execute({
    sql: `INSERT INTO telebey_markets
      (country_code, name, region, currency, fx_rate_from_usd, vat_rate_pct, languages_json, default_language, enabled, launch_stage, preferred_providers_json, regulatory_json, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(country_code) DO UPDATE SET
        name = excluded.name,
        region = excluded.region,
        currency = excluded.currency,
        fx_rate_from_usd = excluded.fx_rate_from_usd,
        vat_rate_pct = excluded.vat_rate_pct,
        languages_json = excluded.languages_json,
        default_language = excluded.default_language,
        enabled = excluded.enabled,
        launch_stage = excluded.launch_stage,
        preferred_providers_json = excluded.preferred_providers_json,
        regulatory_json = excluded.regulatory_json,
        updated_at = excluded.updated_at`,
    args: [
      merged.countryCode,
      merged.name,
      merged.region,
      merged.currency,
      merged.fxRateFromUsd,
      merged.vatRatePct,
      JSON.stringify(merged.languages),
      merged.defaultLanguage,
      merged.enabled ? 1 : 0,
      merged.launchStage,
      JSON.stringify(merged.preferredProviders),
      JSON.stringify(merged.regulatory),
      now
    ]
  });

  invalidateCache('global:markets:');
  invalidateCache('global:catalog:');
  return merged;
}
