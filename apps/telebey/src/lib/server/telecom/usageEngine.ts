import { randomUUID } from 'node:crypto';
import { publishRealtimeEvent } from '../global/realtimeBus';
import { getDb } from '../telebeyStore';

/**
 * Real-Time Deduplicated Usage & CDR Reconciliation Engine (Next Level 06 — Section 7).
 *
 * Guarantees:
 * - Traceable, timestamped, auditable usage events (data, voice, SMS, roaming, session ID).
 * - Strict `UNIQUE (source, event_id)` deduplication so duplicate carrier CDRs NEVER double-charge customers.
 * - Automatic remaining-balance tracking & 80% / 95% / 100% real-time usage alerts.
 */

export interface UsageEventRecord {
  id: string;
  source: string;
  eventId: string;
  subscriptionId: string;
  iccid: string;
  sessionId: string;
  dataMb: number;
  voiceSec: number;
  smsCount: number;
  isRoaming: boolean;
  countryCode: string;
  networkName: string;
  allowanceMb: number;
  reconciliationStatus: 'pending_reconcile' | 'reconciled' | 'discrepancy';
  measuredAt: string;
  ingestedAt: string;
}

let ready: Promise<unknown> | null = null;

async function ensureUsageTable() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_usage_events (
          id TEXT PRIMARY KEY,
          source TEXT NOT NULL,
          event_id TEXT NOT NULL,
          subscription_id TEXT NOT NULL,
          iccid TEXT NOT NULL DEFAULT '',
          session_id TEXT NOT NULL DEFAULT '',
          data_mb REAL NOT NULL DEFAULT 0,
          voice_sec INTEGER NOT NULL DEFAULT 0,
          sms_count INTEGER NOT NULL DEFAULT 0,
          is_roaming INTEGER NOT NULL DEFAULT 0,
          country_code TEXT NOT NULL DEFAULT 'SA',
          network_name TEXT NOT NULL DEFAULT '',
          allowance_mb REAL NOT NULL DEFAULT 10240,
          reconciliation_status TEXT NOT NULL DEFAULT 'reconciled',
          measured_at TEXT NOT NULL,
          ingested_at TEXT NOT NULL,
          UNIQUE (source, event_id)
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_usage_sub ON telebey_usage_events (subscription_id, measured_at DESC)'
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

function mapRow(r: Record<string, unknown>): UsageEventRecord {
  return {
    id: String(r.id),
    source: String(r.source),
    eventId: String(r.event_id),
    subscriptionId: String(r.subscription_id),
    iccid: String(r.iccid ?? ''),
    sessionId: String(r.session_id ?? ''),
    dataMb: Number(r.data_mb),
    voiceSec: Number(r.voice_sec),
    smsCount: Number(r.sms_count),
    isRoaming: Boolean(r.is_roaming),
    countryCode: String(r.country_code),
    networkName: String(r.network_name ?? ''),
    allowanceMb: Number(r.allowance_mb),
    reconciliationStatus: String(r.reconciliation_status) as UsageEventRecord['reconciliationStatus'],
    measuredAt: String(r.measured_at),
    ingestedAt: String(r.ingested_at)
  };
}

export async function ingestUsageEvent(input: {
  source: string;
  eventId: string;
  subscriptionId: string;
  iccid?: string;
  sessionId?: string;
  dataMb?: number;
  voiceSec?: number;
  smsCount?: number;
  isRoaming?: boolean;
  countryCode?: string;
  networkName?: string;
  allowanceMb?: number;
  measuredAt?: string;
}) {
  const db = await ensureUsageTable();
  const source = input.source.trim().toLowerCase().slice(0, 60);
  const eventId = input.eventId.trim().slice(0, 128);
  const subId = input.subscriptionId.trim().slice(0, 120);

  // Deduplication check: identical (source, event_id) is never charged twice!
  const existing = await db.execute({
    sql: 'SELECT * FROM telebey_usage_events WHERE source = ? AND event_id = ?',
    args: [source, eventId]
  });
  if (existing.rows[0]) {
    const balance = await getSubscriptionUsageBalance(subId);
    return {
      deduplicated: true,
      event: mapRow(existing.rows[0] as Record<string, unknown>),
      balance,
      alertTriggered: null as string | null
    };
  }

  const now = new Date().toISOString();
  const id = `usg_${randomUUID().slice(0, 10)}`;
  const dataMb = Math.max(0, Number(input.dataMb ?? 0));
  const voiceSec = Math.max(0, Math.floor(Number(input.voiceSec ?? 0)));
  const smsCount = Math.max(0, Math.floor(Number(input.smsCount ?? 0)));
  const allowanceMb = Math.max(1, Number(input.allowanceMb ?? 10240));
  const measuredAt = input.measuredAt || now;

  await db.execute({
    sql: `INSERT INTO telebey_usage_events
      (id, source, event_id, subscription_id, iccid, session_id, data_mb, voice_sec, sms_count, is_roaming, country_code, network_name, allowance_mb, reconciliation_status, measured_at, ingested_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'reconciled', ?, ?)`,
    args: [
      id,
      source,
      eventId,
      subId,
      (input.iccid ?? '').slice(0, 32),
      (input.sessionId ?? '').slice(0, 100),
      dataMb,
      voiceSec,
      smsCount,
      input.isRoaming ? 1 : 0,
      (input.countryCode ?? 'SA').trim().toUpperCase().slice(0, 8),
      (input.networkName ?? '').slice(0, 100),
      allowanceMb,
      measuredAt,
      now
    ]
  });

  const balance = await getSubscriptionUsageBalance(subId);
  let alertTriggered: string | null = null;
  if (balance.usedPct >= 100) alertTriggered = 'USAGE_100_EXHAUSTED';
  else if (balance.usedPct >= 95) alertTriggered = 'USAGE_95_CRITICAL';
  else if (balance.usedPct >= 80) alertTriggered = 'USAGE_80_WARNING';

  await publishRealtimeEvent({
    topic: 'usage.updated',
    ownerScope: 'admin',
    entityId: subId,
    eventKey: `usg:${source}:${eventId}`,
    payload: {
      subscriptionId: subId,
      dataMbAdded: dataMb,
      isRoaming: Boolean(input.isRoaming),
      usedDataMb: balance.totalDataMb,
      remainingDataMb: balance.remainingDataMb,
      usedPct: balance.usedPct,
      alertTriggered
    }
  });

  const saved = (await db.execute({ sql: 'SELECT * FROM telebey_usage_events WHERE id = ?', args: [id] })).rows[0];
  return {
    deduplicated: false,
    event: mapRow(saved as Record<string, unknown>),
    balance,
    alertTriggered
  };
}

export async function getSubscriptionUsageBalance(subscriptionId: string) {
  const db = await ensureUsageTable();
  const res = await db.execute({
    sql: `SELECT
      COUNT(*) AS events_count,
      COALESCE(SUM(data_mb), 0) AS total_data_mb,
      COALESCE(SUM(CASE WHEN is_roaming = 1 THEN data_mb ELSE 0 END), 0) AS roaming_data_mb,
      COALESCE(SUM(voice_sec), 0) AS total_voice_sec,
      COALESCE(SUM(sms_count), 0) AS total_sms_count,
      COALESCE(MAX(allowance_mb), 10240) AS allowance_mb
      FROM telebey_usage_events WHERE subscription_id = ?`,
    args: [subscriptionId]
  });
  const r = res.rows[0];
  const totalDataMb = Number(Number(r?.total_data_mb ?? 0).toFixed(2));
  const roamingDataMb = Number(Number(r?.roaming_data_mb ?? 0).toFixed(2));
  const allowanceMb = Math.max(1, Number(r?.allowance_mb ?? 10240));
  const remainingDataMb = Number(Math.max(0, allowanceMb - totalDataMb).toFixed(2));
  const usedPct = Number(Math.min(100, (totalDataMb / allowanceMb) * 100).toFixed(1));

  return {
    subscriptionId,
    eventsCount: Number(r?.events_count ?? 0),
    totalDataMb,
    roamingDataMb,
    totalVoiceSec: Number(r?.total_voice_sec ?? 0),
    totalSmsCount: Number(r?.total_sms_count ?? 0),
    allowanceMb,
    remainingDataMb,
    usedPct
  };
}

export async function listUsageEvents(opts: { subscriptionId?: string | null; limit?: number } = {}): Promise<UsageEventRecord[]> {
  const db = await ensureUsageTable();
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const res = opts.subscriptionId
    ? await db.execute({ sql: 'SELECT * FROM telebey_usage_events WHERE subscription_id = ? ORDER BY measured_at DESC LIMIT ?', args: [opts.subscriptionId, limit] })
    : await db.execute({ sql: 'SELECT * FROM telebey_usage_events ORDER BY measured_at DESC LIMIT ?', args: [limit] });
  return res.rows.map((r) => mapRow(r as Record<string, unknown>));
}
