import { cached, invalidateCache } from '../fastCache';
import { getDb } from '../telebeyStore';

/**
 * International Roaming Management Engine (Next Level 06 — Section 8).
 * Tracks wholesale roaming partners, country availability, tariffs, restrictions, and status.
 *
 * Honesty Rule: Never claims direct GSMA AA.12/AA.14 bilateral roaming without signed operator
 * agreements and IR.21/IPX technical interconnections.
 */

export interface RoamingZoneConfig {
  id: string;
  countryCode: string;
  countryName: string;
  partnerNetworks: string[];
  wholesaleProvider: string;
  agreementType: 'wholesale_esim_roaming' | 'direct_bilateral_pending';
  tariffPerGbUsdCents: number;
  tariffPerMinVoiceUsdCents: number;
  tariffPerSmsUsdCents: number;
  roamingAllowed: boolean;
  maxDailyDataCapMb: number;
  notes: string;
  updatedAt: string;
}

const DEFAULT_ROAMING_ZONES: Omit<RoamingZoneConfig, 'updatedAt'>[] = [
  {
    id: 'roam_sa',
    countryCode: 'SA',
    countryName: 'Saudi Arabia',
    partnerNetworks: ['STC', 'Mobily', 'Zain KSA'],
    wholesaleProvider: 'firsty',
    agreementType: 'wholesale_esim_roaming',
    tariffPerGbUsdCents: 160,
    tariffPerMinVoiceUsdCents: 0,
    tariffPerSmsUsdCents: 0,
    roamingAllowed: true,
    maxDailyDataCapMb: 5120,
    notes: 'Delivered via authorized wholesale eSIM partner; direct bilateral MNO roaming pending CST/host agreements.'
  },
  {
    id: 'roam_ae',
    countryCode: 'AE',
    countryName: 'United Arab Emirates',
    partnerNetworks: ['du', 'Etisalat (e&)'],
    wholesaleProvider: 'firsty',
    agreementType: 'wholesale_esim_roaming',
    tariffPerGbUsdCents: 140,
    tariffPerMinVoiceUsdCents: 0,
    tariffPerSmsUsdCents: 0,
    roamingAllowed: true,
    maxDailyDataCapMb: 5120,
    notes: 'Wholesale travel eSIM roaming; SPN TELEBEY pending real Dubai verification on du & Etisalat.'
  },
  {
    id: 'roam_nl',
    countryCode: 'NL',
    countryName: 'Netherlands',
    partnerNetworks: ['KPN', 'Vodafone NL'],
    wholesaleProvider: 'telnyx',
    agreementType: 'wholesale_esim_roaming',
    tariffPerGbUsdCents: 130,
    tariffPerMinVoiceUsdCents: 5,
    tariffPerSmsUsdCents: 2,
    roamingAllowed: true,
    maxDailyDataCapMb: 10240,
    notes: 'EU wholesale roaming partner coverage via Telnyx/Firsty.'
  },
  {
    id: 'roam_be',
    countryCode: 'BE',
    countryName: 'Belgium',
    partnerNetworks: ['Proximus', 'Orange BE'],
    wholesaleProvider: 'telnyx',
    agreementType: 'wholesale_esim_roaming',
    tariffPerGbUsdCents: 130,
    tariffPerMinVoiceUsdCents: 5,
    tariffPerSmsUsdCents: 2,
    roamingAllowed: true,
    maxDailyDataCapMb: 10240,
    notes: 'EU wholesale roaming partner coverage via Telnyx/Firsty.'
  },
  {
    id: 'roam_eu',
    countryCode: 'EU',
    countryName: 'European Union (30+ Countries)',
    partnerNetworks: ['Tier-1 EU Roaming Partners'],
    wholesaleProvider: 'firsty',
    agreementType: 'wholesale_esim_roaming',
    tariffPerGbUsdCents: 130,
    tariffPerMinVoiceUsdCents: 0,
    tariffPerSmsUsdCents: 0,
    roamingAllowed: true,
    maxDailyDataCapMb: 10240,
    notes: 'Multi-country EU travel roaming bundle through wholesale partner.'
  }
];

let ready: Promise<unknown> | null = null;

async function ensureRoamingTables() {
  const db = await getDb();
  ready ??= (async () => {
    await db.batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_roaming_agreements (
          id TEXT PRIMARY KEY,
          country_code TEXT NOT NULL UNIQUE,
          country_name TEXT NOT NULL,
          partner_networks_json TEXT NOT NULL,
          wholesale_provider TEXT NOT NULL,
          agreement_type TEXT NOT NULL DEFAULT 'wholesale_esim_roaming',
          tariff_per_gb_usd_cents INTEGER NOT NULL DEFAULT 150,
          tariff_per_min_voice_usd_cents INTEGER NOT NULL DEFAULT 0,
          tariff_per_sms_usd_cents INTEGER NOT NULL DEFAULT 0,
          roaming_allowed INTEGER NOT NULL DEFAULT 1,
          max_daily_data_cap_mb INTEGER NOT NULL DEFAULT 5120,
          notes TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_roaming_controls (
          subscription_id TEXT PRIMARY KEY,
          roaming_enabled INTEGER NOT NULL DEFAULT 1,
          blocked_countries_json TEXT NOT NULL DEFAULT '[]',
          daily_cap_mb INTEGER NOT NULL DEFAULT 5120,
          updated_at TEXT NOT NULL
        )`
      ],
      'write'
    );

    const existing = await db.execute('SELECT COUNT(*) AS c FROM telebey_roaming_agreements');
    if (Number(existing.rows[0]?.c ?? 0) === 0) {
      const now = new Date().toISOString();
      await db.batch(
        DEFAULT_ROAMING_ZONES.map((z) => ({
          sql: `INSERT OR IGNORE INTO telebey_roaming_agreements
            (id, country_code, country_name, partner_networks_json, wholesale_provider, agreement_type, tariff_per_gb_usd_cents, tariff_per_min_voice_usd_cents, tariff_per_sms_usd_cents, roaming_allowed, max_daily_data_cap_mb, notes, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            z.id,
            z.countryCode,
            z.countryName,
            JSON.stringify(z.partnerNetworks),
            z.wholesaleProvider,
            z.agreementType,
            z.tariffPerGbUsdCents,
            z.tariffPerMinVoiceUsdCents,
            z.tariffPerSmsUsdCents,
            z.roamingAllowed ? 1 : 0,
            z.maxDailyDataCapMb,
            z.notes,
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

function mapZone(r: Record<string, unknown>): RoamingZoneConfig {
  return {
    id: String(r.id),
    countryCode: String(r.country_code),
    countryName: String(r.country_name),
    partnerNetworks: JSON.parse(String(r.partner_networks_json ?? '[]')) as string[],
    wholesaleProvider: String(r.wholesale_provider),
    agreementType: String(r.agreement_type) as RoamingZoneConfig['agreementType'],
    tariffPerGbUsdCents: Number(r.tariff_per_gb_usd_cents),
    tariffPerMinVoiceUsdCents: Number(r.tariff_per_min_voice_usd_cents),
    tariffPerSmsUsdCents: Number(r.tariff_per_sms_usd_cents),
    roamingAllowed: Boolean(r.roaming_allowed),
    maxDailyDataCapMb: Number(r.max_daily_data_cap_mb),
    notes: String(r.notes ?? ''),
    updatedAt: String(r.updated_at)
  };
}

export async function listRoamingZones(): Promise<RoamingZoneConfig[]> {
  return cached('telecom:roaming:zones', 30_000, async () => {
    const db = await ensureRoamingTables();
    const res = await db.execute('SELECT * FROM telebey_roaming_agreements ORDER BY country_code ASC');
    return res.rows.map((r) => mapZone(r as Record<string, unknown>));
  });
}

export async function setSubscriptionRoamingControl(input: {
  subscriptionId: string;
  roamingEnabled: boolean;
  blockedCountries?: string[];
  dailyCapMb?: number;
}) {
  const db = await ensureRoamingTables();
  const now = new Date().toISOString();
  const blocked = (input.blockedCountries ?? []).map((c) => c.trim().toUpperCase().slice(0, 8)).filter(Boolean);
  const dailyCapMb = Math.max(0, Math.min(Math.floor(input.dailyCapMb ?? 5120), 102400));

  await db.execute({
    sql: `INSERT INTO telebey_roaming_controls (subscription_id, roaming_enabled, blocked_countries_json, daily_cap_mb, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(subscription_id) DO UPDATE SET
        roaming_enabled = excluded.roaming_enabled,
        blocked_countries_json = excluded.blocked_countries_json,
        daily_cap_mb = excluded.daily_cap_mb,
        updated_at = excluded.updated_at`,
    args: [input.subscriptionId, input.roamingEnabled ? 1 : 0, JSON.stringify(blocked), dailyCapMb, now]
  });

  invalidateCache('telecom:roaming:');
  return { subscriptionId: input.subscriptionId, roamingEnabled: input.roamingEnabled, blockedCountries: blocked, dailyCapMb, updatedAt: now };
}
