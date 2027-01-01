import { cached, invalidateCache } from '../fastCache';
import { getDb } from '../telebeyStore';

/**
 * Global MVNO & Multi-MNO Network Orchestration Engine (Next Level 06 — Sections 3 & 5).
 * Manages country-specific licensed mobile network operators, explicit 2G/3G/4G/5G-NSA/5G-SA
 * capability flags, wholesale provider mappings, and GSMA RSP compliance guardrails.
 */

export type NetworkTech = '2G' | '3G' | '4G_LTE' | '5G_NSA' | '5G_SA';

export interface MnoOperatorConfig {
  id: string;
  countryCode: string;
  operatorName: string;
  mccMnc: string; // e.g., 420-01 for STC KSA
  wholesaleProvider: string;
  integrationModel: 'wholesale_esim_provider' | 'mvne_aggregator' | 'direct_mno_pending';
  supportedTechnologies: NetworkTech[];
  supportsEsimRsp: boolean;
  supportsPhysicalSim: boolean;
  supportsVoice: boolean;
  supportsSms: boolean;
  smdpCertifiedPartner: boolean;
  status: 'operational' | 'degraded' | 'maintenance' | 'planned';
  lastSyncedAt: string;
}

const DEFAULT_OPERATORS: Omit<MnoOperatorConfig, 'lastSyncedAt'>[] = [
  {
    id: 'mno_sa_stc',
    countryCode: 'SA',
    operatorName: 'STC (Saudi Telecom)',
    mccMnc: '420-01',
    wholesaleProvider: 'firsty',
    integrationModel: 'wholesale_esim_provider',
    supportedTechnologies: ['4G_LTE', '5G_NSA', '5G_SA'],
    supportsEsimRsp: true,
    supportsPhysicalSim: true,
    supportsVoice: false,
    supportsSms: false,
    smdpCertifiedPartner: true,
    status: 'operational'
  },
  {
    id: 'mno_sa_mobily',
    countryCode: 'SA',
    operatorName: 'Mobily (Etihad Etisalat)',
    mccMnc: '420-03',
    wholesaleProvider: 'zetexa',
    integrationModel: 'wholesale_esim_provider',
    supportedTechnologies: ['4G_LTE', '5G_NSA'],
    supportsEsimRsp: true,
    supportsPhysicalSim: false,
    supportsVoice: false,
    supportsSms: false,
    smdpCertifiedPartner: true,
    status: 'operational'
  },
  {
    id: 'mno_sa_zain',
    countryCode: 'SA',
    operatorName: 'Zain KSA',
    mccMnc: '420-04',
    wholesaleProvider: 'miragetel',
    integrationModel: 'wholesale_esim_provider',
    supportedTechnologies: ['4G_LTE', '5G_NSA'],
    supportsEsimRsp: true,
    supportsPhysicalSim: false,
    supportsVoice: false,
    supportsSms: false,
    smdpCertifiedPartner: true,
    status: 'operational'
  },
  {
    id: 'mno_ae_du',
    countryCode: 'AE',
    operatorName: 'du (EITC UAE)',
    mccMnc: '424-03',
    wholesaleProvider: 'firsty',
    integrationModel: 'wholesale_esim_provider',
    supportedTechnologies: ['4G_LTE', '5G_NSA'],
    supportsEsimRsp: true,
    supportsPhysicalSim: true,
    supportsVoice: false,
    supportsSms: false,
    smdpCertifiedPartner: true,
    status: 'operational'
  },
  {
    id: 'mno_ae_etisalat',
    countryCode: 'AE',
    operatorName: 'Etisalat (e& UAE)',
    mccMnc: '424-02',
    wholesaleProvider: 'miragetel',
    integrationModel: 'wholesale_esim_provider',
    supportedTechnologies: ['4G_LTE', '5G_NSA', '5G_SA'],
    supportsEsimRsp: true,
    supportsPhysicalSim: true,
    supportsVoice: false,
    supportsSms: false,
    smdpCertifiedPartner: true,
    status: 'operational'
  },
  {
    id: 'mno_nl_kpn',
    countryCode: 'NL',
    operatorName: 'KPN Netherlands',
    mccMnc: '204-08',
    wholesaleProvider: 'telnyx',
    integrationModel: 'wholesale_esim_provider',
    supportedTechnologies: ['2G', '4G_LTE', '5G_NSA'],
    supportsEsimRsp: true,
    supportsPhysicalSim: true,
    supportsVoice: true,
    supportsSms: true,
    smdpCertifiedPartner: true,
    status: 'operational'
  },
  {
    id: 'mno_nl_vodafone',
    countryCode: 'NL',
    operatorName: 'VodafoneZiggo NL',
    mccMnc: '204-04',
    wholesaleProvider: 'firsty',
    integrationModel: 'wholesale_esim_provider',
    supportedTechnologies: ['4G_LTE', '5G_NSA'],
    supportsEsimRsp: true,
    supportsPhysicalSim: false,
    supportsVoice: false,
    supportsSms: false,
    smdpCertifiedPartner: true,
    status: 'operational'
  },
  {
    id: 'mno_be_proximus',
    countryCode: 'BE',
    operatorName: 'Proximus Belgium',
    mccMnc: '206-01',
    wholesaleProvider: 'telnyx',
    integrationModel: 'wholesale_esim_provider',
    supportedTechnologies: ['2G', '3G', '4G_LTE', '5G_NSA'],
    supportsEsimRsp: true,
    supportsPhysicalSim: true,
    supportsVoice: true,
    supportsSms: true,
    smdpCertifiedPartner: true,
    status: 'operational'
  },
  {
    id: 'mno_be_orange',
    countryCode: 'BE',
    operatorName: 'Orange Belgium',
    mccMnc: '206-10',
    wholesaleProvider: 'firsty',
    integrationModel: 'wholesale_esim_provider',
    supportedTechnologies: ['4G_LTE', '5G_NSA'],
    supportsEsimRsp: true,
    supportsPhysicalSim: false,
    supportsVoice: false,
    supportsSms: false,
    smdpCertifiedPartner: true,
    status: 'operational'
  }
];

let ready: Promise<unknown> | null = null;

async function ensureMnoTable() {
  const db = await getDb();
  ready ??= (async () => {
    await db.execute(`CREATE TABLE IF NOT EXISTS telebey_mno_operators (
      id TEXT PRIMARY KEY,
      country_code TEXT NOT NULL,
      operator_name TEXT NOT NULL,
      mcc_mnc TEXT NOT NULL,
      wholesale_provider TEXT NOT NULL,
      integration_model TEXT NOT NULL DEFAULT 'wholesale_esim_provider',
      technologies_json TEXT NOT NULL,
      supports_esim_rsp INTEGER NOT NULL DEFAULT 1,
      supports_physical_sim INTEGER NOT NULL DEFAULT 0,
      supports_voice INTEGER NOT NULL DEFAULT 0,
      supports_sms INTEGER NOT NULL DEFAULT 0,
      smdp_certified_partner INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'operational',
      last_synced_at TEXT NOT NULL
    )`);
    const existing = await db.execute('SELECT COUNT(*) AS c FROM telebey_mno_operators');
    if (Number(existing.rows[0]?.c ?? 0) === 0) {
      const now = new Date().toISOString();
      await db.batch(
        DEFAULT_OPERATORS.map((op) => ({
          sql: `INSERT OR IGNORE INTO telebey_mno_operators
            (id, country_code, operator_name, mcc_mnc, wholesale_provider, integration_model, technologies_json, supports_esim_rsp, supports_physical_sim, supports_voice, supports_sms, smdp_certified_partner, status, last_synced_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            op.id,
            op.countryCode,
            op.operatorName,
            op.mccMnc,
            op.wholesaleProvider,
            op.integrationModel,
            JSON.stringify(op.supportedTechnologies),
            op.supportsEsimRsp ? 1 : 0,
            op.supportsPhysicalSim ? 1 : 0,
            op.supportsVoice ? 1 : 0,
            op.supportsSms ? 1 : 0,
            op.smdpCertifiedPartner ? 1 : 0,
            op.status,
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

function mapRow(r: Record<string, unknown>): MnoOperatorConfig {
  return {
    id: String(r.id),
    countryCode: String(r.country_code),
    operatorName: String(r.operator_name),
    mccMnc: String(r.mcc_mnc),
    wholesaleProvider: String(r.wholesale_provider),
    integrationModel: String(r.integration_model) as MnoOperatorConfig['integrationModel'],
    supportedTechnologies: JSON.parse(String(r.technologies_json ?? '["4G_LTE"]')) as NetworkTech[],
    supportsEsimRsp: Boolean(r.supports_esim_rsp),
    supportsPhysicalSim: Boolean(r.supports_physical_sim),
    supportsVoice: Boolean(r.supports_voice),
    supportsSms: Boolean(r.supports_sms),
    smdpCertifiedPartner: Boolean(r.smdp_certified_partner),
    status: String(r.status) as MnoOperatorConfig['status'],
    lastSyncedAt: String(r.last_synced_at)
  };
}

export async function listMnoOperators(opts: { countryCode?: string | null; tech?: NetworkTech | null } = {}): Promise<MnoOperatorConfig[]> {
  const cc = opts.countryCode?.trim().toUpperCase() || 'ALL';
  const tech = opts.tech || 'ALL';
  return cached(`telecom:mno:${cc}:${tech}`, 20_000, async () => {
    const db = await ensureMnoTable();
    const res =
      cc === 'ALL'
        ? await db.execute('SELECT * FROM telebey_mno_operators ORDER BY country_code ASC, operator_name ASC')
        : await db.execute({ sql: 'SELECT * FROM telebey_mno_operators WHERE country_code = ? ORDER BY operator_name ASC', args: [cc] });
    const all = res.rows.map((r) => mapRow(r as Record<string, unknown>));
    return opts.tech ? all.filter((op) => op.supportedTechnologies.includes(opts.tech!)) : all;
  });
}

export async function upsertMnoOperator(input: Partial<MnoOperatorConfig> & { id: string; countryCode: string; operatorName: string; mccMnc: string; wholesaleProvider: string }) {
  const db = await ensureMnoTable();
  const now = new Date().toISOString();
  const op: MnoOperatorConfig = {
    id: input.id.trim().slice(0, 64),
    countryCode: input.countryCode.trim().toUpperCase().slice(0, 8),
    operatorName: input.operatorName.trim().slice(0, 120),
    mccMnc: input.mccMnc.trim().slice(0, 16),
    wholesaleProvider: input.wholesaleProvider.trim().toLowerCase().slice(0, 40),
    integrationModel: input.integrationModel ?? 'wholesale_esim_provider',
    supportedTechnologies: input.supportedTechnologies?.length ? input.supportedTechnologies : ['4G_LTE'],
    supportsEsimRsp: input.supportsEsimRsp ?? true,
    supportsPhysicalSim: input.supportsPhysicalSim ?? false,
    supportsVoice: input.supportsVoice ?? false,
    supportsSms: input.supportsSms ?? false,
    smdpCertifiedPartner: input.smdpCertifiedPartner ?? true,
    status: input.status ?? 'operational',
    lastSyncedAt: now
  };

  await db.execute({
    sql: `INSERT INTO telebey_mno_operators
      (id, country_code, operator_name, mcc_mnc, wholesale_provider, integration_model, technologies_json, supports_esim_rsp, supports_physical_sim, supports_voice, supports_sms, smdp_certified_partner, status, last_synced_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        country_code = excluded.country_code,
        operator_name = excluded.operator_name,
        mcc_mnc = excluded.mcc_mnc,
        wholesale_provider = excluded.wholesale_provider,
        integration_model = excluded.integration_model,
        technologies_json = excluded.technologies_json,
        supports_esim_rsp = excluded.supports_esim_rsp,
        supports_physical_sim = excluded.supports_physical_sim,
        supports_voice = excluded.supports_voice,
        supports_sms = excluded.supports_sms,
        smdp_certified_partner = excluded.smdp_certified_partner,
        status = excluded.status,
        last_synced_at = excluded.last_synced_at`,
    args: [
      op.id,
      op.countryCode,
      op.operatorName,
      op.mccMnc,
      op.wholesaleProvider,
      op.integrationModel,
      JSON.stringify(op.supportedTechnologies),
      op.supportsEsimRsp ? 1 : 0,
      op.supportsPhysicalSim ? 1 : 0,
      op.supportsVoice ? 1 : 0,
      op.supportsSms ? 1 : 0,
      op.smdpCertifiedPartner ? 1 : 0,
      op.status,
      now
    ]
  });

  invalidateCache('telecom:mno:');
  return op;
}

export function mvnoCoreGovernanceStatus() {
  return {
    architectureMode: 'light_mvno_wholesale_orchestrator',
    ownMobileCoreLive: false,
    ownMobileCoreLabCandidates: ['free5GC (Apache-2.0)', 'Open5GS (AGPL-3.0 isolated)', 'UERANSIM (AGPL-3.0 simulator)'],
    gsmaRspPolicy: {
      certifiedSmdpProviderRequired: true,
      uncertifiedLocalSmdpProhibited: true,
      standards: ['GSMA SGP.22 (Consumer eSIM)', 'GSMA SGP.32 (IoT eSIM)', 'GSMA SAS-SM Certification']
    },
    licensingGate: 'Own 4G/5G core deployment remains isolated to dev/test until national telecom license, spectrum/MNO host agreement, and interconnection are legally authorized.'
  };
}
