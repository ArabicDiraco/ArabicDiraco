import { randomUUID } from 'node:crypto';
import { listMnoOperators, type NetworkTech } from '../telecom/mvnoEngine';
import { listRoamingZones } from '../telecom/roamingEngine';
import { getDb } from '../telebeyStore';

/**
 * Global Network Intelligence: Normalized Telemetry Pipeline, Auditable Provider Quality Scoring,
 * Global Network Map, Roaming Intelligence & Predictive Monitoring (Next Level 14 — Sections 1, 2, 4, 5, 8, 9, 12).
 *
 * Truthfulness Rules:
 * 1. Always distinguish `directly_measured`, `provider_reported`, and `estimated` telemetry.
 * 2. Never fabricate provider scores — when zero real telemetry exists, return `hasMeasuredData: false`.
 * 3. Commercial coverage map NEVER claims guaranteed indoor RF signal coverage.
 * 4. Predictions/anomalies are NEVER labeled as confirmed outages.
 */

export type TelemetryMetricType =
  | 'availability_pct'
  | 'activation_success_pct'
  | 'provisioning_success_pct'
  | 'latency_ms'
  | 'packet_loss_pct'
  | 'throughput_mbps'
  | 'sms_delivery_pct'
  | 'voice_availability_pct'
  | 'roaming_reliability_pct'
  | 'api_response_ms';

export type TelemetryDataSource = 'directly_measured' | 'provider_reported' | 'estimated';
export type TelemetryMeasurementMethod = 'synthetic_probe' | 'provider_api' | 'provider_webhook' | 'infra_metric' | 'app_log';
export type TelemetryConfidence = 'high' | 'medium' | 'low';

export interface TelemetrySample {
  id: string;
  dedupKey: string;
  providerId: string;
  country: string;
  networkId: string;
  metricType: TelemetryMetricType;
  metricValue: number;
  timestamp: string;
  dataSource: TelemetryDataSource;
  measurementMethod: TelemetryMeasurementMethod;
  confidence: TelemetryConfidence;
  collectionStatus: 'ok' | 'partial' | 'stale';
  retentionDays: number;
}

const COUNTRY_COORDS: Record<string, { name: string; lat: number; lng: number }> = {
  SA: { name: 'Saudi Arabia', lat: 24.7136, lng: 46.6753 },
  AE: { name: 'United Arab Emirates', lat: 25.2048, lng: 55.2708 },
  NL: { name: 'Netherlands', lat: 52.3676, lng: 4.9041 },
  BE: { name: 'Belgium', lat: 50.8503, lng: 4.3517 },
  DE: { name: 'Germany', lat: 52.52, lng: 13.405 },
  FR: { name: 'France', lat: 48.8566, lng: 2.3522 },
  GB: { name: 'United Kingdom', lat: 51.5072, lng: -0.1276 },
  EU: { name: 'European Union', lat: 50.1109, lng: 8.6821 },
  US: { name: 'United States', lat: 38.9072, lng: -77.0369 },
  SG: { name: 'Singapore', lat: 1.3521, lng: 103.8198 }
};

let ready: Promise<unknown> | null = null;

export async function ensureNetIntelTables() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_net_telemetry (
          id TEXT PRIMARY KEY,
          dedup_key TEXT NOT NULL UNIQUE,
          provider_id TEXT NOT NULL,
          country TEXT NOT NULL,
          network_id TEXT NOT NULL DEFAULT '',
          metric_type TEXT NOT NULL,
          metric_value REAL NOT NULL,
          measured_at TEXT NOT NULL,
          data_source TEXT NOT NULL,
          measurement_method TEXT NOT NULL,
          confidence TEXT NOT NULL,
          collection_status TEXT NOT NULL DEFAULT 'ok',
          retention_days INTEGER NOT NULL DEFAULT 90
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_net_incidents (
          id TEXT PRIMARY KEY,
          category TEXT NOT NULL,
          severity TEXT NOT NULL,
          title TEXT NOT NULL,
          affected_providers_json TEXT NOT NULL,
          affected_countries_json TEXT NOT NULL,
          affected_services_json TEXT NOT NULL,
          detection_source TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'open',
          owner TEXT NOT NULL DEFAULT 'noc-oncall',
          customer_impact TEXT NOT NULL DEFAULT '',
          root_cause TEXT NOT NULL DEFAULT '',
          resolution TEXT NOT NULL DEFAULT '',
          timeline_json TEXT NOT NULL,
          started_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_net_tel_provider ON telebey_net_telemetry (provider_id, country, measured_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_net_inc_status ON telebey_net_incidents (status, severity, started_at DESC)'
      ],
      'write'
    )
    .catch((err) => {
      ready = null;
      throw err;
    });
  await ready;
  return db;
}

/** Scrubs sensitive tokens/keys so credentials can never land in telemetry fields. */
export function scrubNetworkSecrets(raw: string): string {
  return raw
    .replace(/\b(sk_live_|sk_test_|xoxb-|ghp_|tbe_live_|tbe_sbx_|tbsup_|tb_tok_)[A-Za-z0-9_-]+/g, '[REDACTED_SECRET]')
    .replace(/(bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]');
}

export async function ingestTelemetrySample(input: {
  dedupKey?: string;
  providerId: string;
  country: string;
  networkId?: string;
  metricType: TelemetryMetricType;
  metricValue: number;
  timestamp?: string;
  dataSource: TelemetryDataSource;
  measurementMethod: TelemetryMeasurementMethod;
  confidence?: TelemetryConfidence;
  collectionStatus?: 'ok' | 'partial' | 'stale';
  retentionDays?: number;
}): Promise<{ deduplicated: boolean; sample: TelemetrySample }> {
  const db = await ensureNetIntelTables();
  const providerId = scrubNetworkSecrets(input.providerId.trim().toLowerCase()).slice(0, 60);
  const country = input.country.trim().toUpperCase().slice(0, 6);
  const networkId = scrubNetworkSecrets((input.networkId ?? '').trim()).slice(0, 80);
  const measuredAt = input.timestamp && !Number.isNaN(Date.parse(input.timestamp)) ? input.timestamp : new Date().toISOString();
  const dedupKey = (input.dedupKey?.trim() || `${providerId}:${country}:${networkId}:${input.metricType}:${measuredAt}`).slice(0, 160);

  const existing = await db.execute({ sql: 'SELECT * FROM telebey_net_telemetry WHERE dedup_key = ?', args: [dedupKey] });
  if (existing.rows[0]) {
    return { deduplicated: true, sample: mapSample(existing.rows[0] as Record<string, unknown>) };
  }

  const id = `tel_${randomUUID().slice(0, 10)}`;
  const confidence: TelemetryConfidence =
    input.confidence ?? (input.dataSource === 'directly_measured' ? 'high' : input.dataSource === 'provider_reported' ? 'medium' : 'low');
  const retention = Math.max(7, Math.min(730, Math.floor(input.retentionDays ?? 90)));

  await db.execute({
    sql: `INSERT INTO telebey_net_telemetry
      (id, dedup_key, provider_id, country, network_id, metric_type, metric_value, measured_at, data_source, measurement_method, confidence, collection_status, retention_days)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      dedupKey,
      providerId,
      country,
      networkId,
      input.metricType,
      Number(input.metricValue),
      measuredAt,
      input.dataSource,
      input.measurementMethod,
      confidence,
      input.collectionStatus ?? 'ok',
      retention
    ]
  });

  return {
    deduplicated: false,
    sample: {
      id,
      dedupKey,
      providerId,
      country,
      networkId,
      metricType: input.metricType,
      metricValue: Number(input.metricValue),
      timestamp: measuredAt,
      dataSource: input.dataSource,
      measurementMethod: input.measurementMethod,
      confidence,
      collectionStatus: input.collectionStatus ?? 'ok',
      retentionDays: retention
    }
  };
}

function mapSample(r: Record<string, unknown>): TelemetrySample {
  return {
    id: String(r.id),
    dedupKey: String(r.dedup_key),
    providerId: String(r.provider_id),
    country: String(r.country),
    networkId: String(r.network_id ?? ''),
    metricType: String(r.metric_type) as TelemetryMetricType,
    metricValue: Number(r.metric_value),
    timestamp: String(r.measured_at),
    dataSource: String(r.data_source) as TelemetryDataSource,
    measurementMethod: String(r.measurement_method) as TelemetryMeasurementMethod,
    confidence: String(r.confidence) as TelemetryConfidence,
    collectionStatus: String(r.collection_status) as 'ok' | 'partial' | 'stale',
    retentionDays: Number(r.retention_days ?? 90)
  };
}

export async function listTelemetrySamples(opts: { providerId?: string | null; country?: string | null; limit?: number } = {}) {
  const db = await ensureNetIntelTables();
  const limit = Math.min(opts.limit ?? 100, 500);
  const res =
    opts.providerId && opts.country
      ? await db.execute({
          sql: 'SELECT * FROM telebey_net_telemetry WHERE provider_id = ? AND country = ? ORDER BY measured_at DESC LIMIT ?',
          args: [opts.providerId.toLowerCase(), opts.country.toUpperCase(), limit]
        })
      : opts.providerId
        ? await db.execute({
            sql: 'SELECT * FROM telebey_net_telemetry WHERE provider_id = ? ORDER BY measured_at DESC LIMIT ?',
            args: [opts.providerId.toLowerCase(), limit]
          })
        : opts.country
          ? await db.execute({
              sql: 'SELECT * FROM telebey_net_telemetry WHERE country = ? ORDER BY measured_at DESC LIMIT ?',
              args: [opts.country.toUpperCase(), limit]
            })
          : await db.execute({ sql: 'SELECT * FROM telebey_net_telemetry ORDER BY measured_at DESC LIMIT ?', args: [limit] });
  return res.rows.map((r) => mapSample(r as Record<string, unknown>));
}

/**
 * Auditable Provider Quality Scoring Engine — computes scores ONLY from stored telemetry & incidents.
 * Explicitly separates directly_measured vs provider_reported vs estimated counts.
 */
export async function computeProviderQualityScores(countryFilter?: string | null) {
  const db = await ensureNetIntelTables();
  const [samples, incRes] = await Promise.all([
    listTelemetrySamples({ country: countryFilter, limit: 500 }),
    db.execute('SELECT affected_providers_json, severity, status FROM telebey_net_incidents')
  ]);

  const incidentCounts = new Map<string, { total: number; open: number }>();
  for (const r of incRes.rows) {
    const provs = JSON.parse(String(r.affected_providers_json ?? '[]')) as string[];
    const isOpen = String(r.status) !== 'resolved';
    for (const p of provs) {
      const k = p.toLowerCase();
      const cur = incidentCounts.get(k) ?? { total: 0, open: 0 };
      cur.total += 1;
      if (isOpen) cur.open += 1;
      incidentCounts.set(k, cur);
    }
  }

  const byProvider = new Map<string, TelemetrySample[]>();
  for (const s of samples) {
    const arr = byProvider.get(s.providerId) ?? [];
    arr.push(s);
    byProvider.set(s.providerId, arr);
  }

  const avg = (arr: TelemetrySample[], metric: TelemetryMetricType): number | null => {
    const vals = arr.filter((s) => s.metricType === metric).map((s) => s.metricValue);
    if (!vals.length) return null;
    return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
  };

  const providers = Array.from(byProvider.entries()).map(([providerId, list]) => {
    const availabilityPct = avg(list, 'availability_pct');
    const activationSuccessPct = avg(list, 'activation_success_pct');
    const provisioningSuccessPct = avg(list, 'provisioning_success_pct');
    const latencyMs = avg(list, 'latency_ms');
    const packetLossPct = avg(list, 'packet_loss_pct');
    const apiResponseMs = avg(list, 'api_response_ms');
    const roamingReliabilityPct = avg(list, 'roaming_reliability_pct');
    const inc = incidentCounts.get(providerId) ?? { total: 0, open: 0 };

    // Transparent weighted audit formula (uses only measured fields; penalizes open incidents)
    let weightedSum = 0;
    let totalWeight = 0;
    const addComponent = (val: number | null, weight: number) => {
      if (val === null) return;
      weightedSum += Math.max(0, Math.min(100, val)) * weight;
      totalWeight += weight;
    };
    addComponent(availabilityPct, 0.3);
    addComponent(activationSuccessPct, 0.25);
    addComponent(provisioningSuccessPct, 0.15);
    addComponent(latencyMs !== null ? Math.max(0, 100 - latencyMs / 10) : null, 0.15);
    addComponent(packetLossPct !== null ? Math.max(0, 100 - packetLossPct * 15) : null, 0.1);
    addComponent(roamingReliabilityPct, 0.05);

    const rawScore = totalWeight > 0 ? weightedSum / totalWeight : null;
    const incidentPenalty = inc.open * 8 + Math.min(10, inc.total * 2);
    const qualityScore = rawScore !== null ? Number(Math.max(0, rawScore - incidentPenalty).toFixed(2)) : null;

    return {
      providerId,
      hasMeasuredData: list.length > 0,
      sampleCount: list.length,
      qualityScore,
      incidentFrequency: inc.total === 0 ? 'low' : inc.total <= 2 ? 'medium' : 'high',
      openIncidents: inc.open,
      totalIncidents: inc.total,
      metrics: {
        availabilityPct,
        activationSuccessPct,
        provisioningSuccessPct,
        latencyMs,
        packetLossPct,
        apiResponseMs,
        roamingReliabilityPct
      },
      provenance: {
        directlyMeasuredSamples: list.filter((s) => s.dataSource === 'directly_measured').length,
        providerReportedSamples: list.filter((s) => s.dataSource === 'provider_reported').length,
        estimatedSamples: list.filter((s) => s.dataSource === 'estimated').length
      },
      countriesCovered: Array.from(new Set(list.map((s) => s.country)))
    };
  });

  providers.sort((a, b) => (b.qualityScore ?? -1) - (a.qualityScore ?? -1));

  return {
    methodology: {
      formula: 'Weighted average of observed metrics (availability 30%, activation 25%, provisioning 15%, latency 15%, packetLoss 10%, roaming 5%) minus incident penalty (8 pts per open incident, 2 pts per historical incident up to 10).',
      neverFabricatesMissingData: true
    },
    countryFilter: countryFilter?.toUpperCase() || null,
    count: providers.length,
    providers
  };
}

/** Interactive Global Network Map payload combining MNOs, roaming zones, quality scores, and active incidents. */
export async function buildGlobalNetworkMap(filters: {
  country?: string | null;
  provider?: string | null;
  technology?: NetworkTech | null;
  status?: string | null;
  severity?: string | null;
} = {}) {
  const db = await ensureNetIntelTables();
  const [operators, zones, scores, incRes] = await Promise.all([
    listMnoOperators({ countryCode: filters.country || null, tech: filters.technology || null }),
    listRoamingZones(),
    computeProviderQualityScores(filters.country || null),
    db.execute('SELECT * FROM telebey_net_incidents ORDER BY started_at DESC LIMIT 100')
  ]);

  const activeIncidents = incRes.rows
    .map((r) => ({
      id: String(r.id),
      category: String(r.category),
      severity: String(r.severity),
      title: String(r.title),
      status: String(r.status),
      affectedProviders: JSON.parse(String(r.affected_providers_json ?? '[]')) as string[],
      affectedCountries: JSON.parse(String(r.affected_countries_json ?? '[]')) as string[]
    }))
    .filter((i) => i.status !== 'resolved')
    .filter((i) => !filters.severity || i.severity === filters.severity.toUpperCase());

  const countryMap = new Map<
    string,
    {
      countryCode: string;
      countryName: string;
      coordinates: { lat: number; lng: number };
      operators: Array<{ id: string; name: string; provider: string; technologies: NetworkTech[]; status: string }>;
      verifiedRoamingZones: string[];
      activeIncidentsCount: number;
      healthStatus: 'healthy' | 'degraded' | 'incident_active' | 'no_live_telemetry';
    }
  >();

  for (const op of operators) {
    if (filters.provider && op.wholesaleProvider.toLowerCase() !== filters.provider.toLowerCase()) continue;
    if (filters.status && op.status !== filters.status) continue;
    const code = op.countryCode.toUpperCase();
    const coord = COUNTRY_COORDS[code] ?? { name: code, lat: 25, lng: 45 };
    const entry = countryMap.get(code) ?? {
      countryCode: code,
      countryName: coord.name,
      coordinates: { lat: coord.lat, lng: coord.lng },
      operators: [],
      verifiedRoamingZones: [],
      activeIncidentsCount: 0,
      healthStatus: 'healthy' as const
    };
    entry.operators.push({
      id: op.id,
      name: op.operatorName,
      provider: op.wholesaleProvider,
      technologies: op.supportedTechnologies,
      status: op.status
    });
    countryMap.set(code, entry);
  }

  for (const z of zones) {
    if (!z.roamingAllowed) continue;
    const entry = countryMap.get(z.countryCode.toUpperCase());
    const label = `${z.countryName} (${z.agreementType})`;
    if (entry && !entry.verifiedRoamingZones.includes(label)) {
      entry.verifiedRoamingZones.push(label);
    }
  }

  for (const inc of activeIncidents) {
    for (const c of inc.affectedCountries) {
      const entry = countryMap.get(c.toUpperCase());
      if (entry) {
        entry.activeIncidentsCount += 1;
        entry.healthStatus = inc.severity === 'P0' || inc.severity === 'P1' ? 'incident_active' : 'degraded';
      }
    }
  }

  return {
    commercialCoverageOnly: true,
    coverageDisclaimer:
      'Displayed operators and roaming zones reflect configured wholesale agreements and commercial coverage metadata — never guaranteed indoor RF signal strength.',
    countries: Array.from(countryMap.values()),
    providerScores: scores.providers,
    activeIncidents
  };
}

/** Roaming Intelligence strictly backed by verified roaming zone configs and stored roaming telemetry. */
export async function buildRoamingIntelligence() {
  const [zones, samples] = await Promise.all([listRoamingZones(), listTelemetrySamples({ limit: 300 })]);
  const roamingSamples = samples.filter((s) => s.metricType === 'roaming_reliability_pct' || s.metricType === 'latency_ms');

  return {
    verifiedAgreementsOnly: true,
    nonInferencePolicy: 'Telebey never infers a commercial roaming relationship solely from technical radio visibility.',
    verifiedZonesCount: zones.length,
    zones: zones.map((z) => ({
      zoneId: z.id,
      countryCode: z.countryCode,
      countryName: z.countryName,
      wholesaleProvider: z.wholesaleProvider,
      agreementType: z.agreementType,
      partnerNetworks: z.partnerNetworks,
      tariffPerGbUsdCents: z.tariffPerGbUsdCents,
      roamingAllowed: z.roamingAllowed,
      observedSamples: roamingSamples.filter((s) => s.country === z.countryCode.toUpperCase()).length
    }))
  };
}

/** Predictive Network Monitoring — strictly distinguishes confirmed_incident, detected_anomaly, forecast, and ai_recommendation. */
export async function runPredictiveNetworkMonitor() {
  const [scores, samples, map] = await Promise.all([
    computeProviderQualityScores(),
    listTelemetrySamples({ limit: 300 }),
    buildGlobalNetworkMap()
  ]);

  const signals: Array<{
    classification: 'confirmed_incident' | 'detected_anomaly' | 'forecast' | 'ai_recommendation';
    severity: 'critical' | 'warning' | 'info';
    providerId: string;
    summary: string;
    supportingEvidence: string;
  }> = [];

  for (const inc of map.activeIncidents) {
    signals.push({
      classification: 'confirmed_incident',
      severity: inc.severity === 'P0' || inc.severity === 'P1' ? 'critical' : 'warning',
      providerId: inc.affectedProviders[0] ?? 'unknown',
      summary: `${inc.severity} ${inc.category}: ${inc.title}`,
      supportingEvidence: `incidentId=${inc.id}, countries=${inc.affectedCountries.join(',')}`
    });
  }

  for (const p of scores.providers) {
    if (p.metrics.latencyMs !== null && p.metrics.latencyMs > 350) {
      signals.push({
        classification: 'detected_anomaly',
        severity: 'warning',
        providerId: p.providerId,
        summary: `Elevated mean latency (${p.metrics.latencyMs}ms) observed for ${p.providerId}.`,
        supportingEvidence: `sampleCount=${p.sampleCount}, directlyMeasured=${p.provenance.directlyMeasuredSamples}`
      });
    }
    if (p.metrics.activationSuccessPct !== null && p.metrics.activationSuccessPct < 95) {
      signals.push({
        classification: 'detected_anomaly',
        severity: 'critical',
        providerId: p.providerId,
        summary: `Degraded eSIM/SIM activation rate (${p.metrics.activationSuccessPct}%) for ${p.providerId}.`,
        supportingEvidence: `sampleCount=${p.sampleCount}`
      });
      signals.push({
        classification: 'forecast',
        severity: 'warning',
        providerId: p.providerId,
        summary: `Forecast: If activation rate remains below 95%, provisioning queue backlog risk increases over the next 24h.`,
        supportingEvidence: 'Historical activation trend extrapolation (NOT a confirmed outage).'
      });
      signals.push({
        classification: 'ai_recommendation',
        severity: 'info',
        providerId: p.providerId,
        summary: `Evaluate routing new orders to higher-scoring failover provider (requires human approval; do NOT auto-reroute active lines).`,
        supportingEvidence: `currentScore=${p.qualityScore}`
      });
    }
  }

  return {
    totalTelemetrySamplesAnalyzed: samples.length,
    predictionPolicy: 'Predictions and anomalies are explicitly labeled and never presented as confirmed outages.',
    counts: {
      confirmedIncidents: signals.filter((s) => s.classification === 'confirmed_incident').length,
      detectedAnomalies: signals.filter((s) => s.classification === 'detected_anomaly').length,
      forecasts: signals.filter((s) => s.classification === 'forecast').length,
      aiRecommendations: signals.filter((s) => s.classification === 'ai_recommendation').length
    },
    signals
  };
}
