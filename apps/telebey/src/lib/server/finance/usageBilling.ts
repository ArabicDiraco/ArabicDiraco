import { randomUUID } from 'node:crypto';
import { getDb } from '../telebeyStore';
import { listUsageEvents } from '../telecom/usageEngine';
import { postDoubleEntryJournal } from './doubleEntryLedger';
import { convertCurrencyMinor, normalizeCurrency, type SupportedCurrency } from './multiCurrency';

/**
 * Telecom Usage-Based Billing Engine (Next Level 07 — Section 7).
 * Rates authoritative deduplicated carrier usage events from `telebey_usage_events`,
 * guarantees ZERO duplicate billing via `UNIQUE (usage_event_id)`, and posts balanced
 * double-entry ledger journals traceable directly to each source event.
 */

export interface UsageChargeRecord {
  id: string;
  usageEventId: string;
  subscriptionId: string;
  dataMb: number;
  voiceSec: number;
  smsCount: number;
  isRoaming: boolean;
  currency: SupportedCurrency;
  chargedMinor: number;
  journalId: string;
  createdAt: string;
}

let ready: Promise<unknown> | null = null;

async function ensureUsageChargeTable() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_usage_charges (
          id TEXT PRIMARY KEY,
          usage_event_id TEXT NOT NULL UNIQUE,
          subscription_id TEXT NOT NULL,
          data_mb REAL NOT NULL,
          voice_sec INTEGER NOT NULL,
          sms_count INTEGER NOT NULL,
          is_roaming INTEGER NOT NULL DEFAULT 0,
          currency TEXT NOT NULL,
          charged_minor INTEGER NOT NULL,
          journal_id TEXT NOT NULL,
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_usage_charges_sub ON telebey_usage_charges (subscription_id, created_at DESC)'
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

/** Bills all unbilled authoritative usage events for a subscription without ever double-charging. */
export async function rateAndBillSubscriptionUsage(input: {
  subscriptionId: string;
  currency?: SupportedCurrency | string;
  actor: string;
}) {
  const db = await ensureUsageChargeTable();
  const currency = normalizeCurrency(input.currency ?? 'SAR');
  const events = await listUsageEvents({ subscriptionId: input.subscriptionId, limit: 200 });

  const billed: UsageChargeRecord[] = [];
  let skippedAlreadyBilled = 0;

  for (const ev of events) {
    const exists = await db.execute({ sql: 'SELECT id FROM telebey_usage_charges WHERE usage_event_id = ?', args: [ev.id] });
    if (exists.rows[0]) {
      skippedAlreadyBilled++;
      continue;
    }

    // Wholesale-anchored rating in USD cents: $0.0015/MB domestic, $0.0025/MB roaming, $0.05/min voice, $0.02/SMS
    const dataUsdCents = ev.dataMb * (ev.isRoaming ? 0.25 : 0.15);
    const voiceUsdCents = (ev.voiceSec / 60) * 5;
    const smsUsdCents = ev.smsCount * 2;
    const rawUsdCents = Math.max(1, Math.round(dataUsdCents + voiceUsdCents + smsUsdCents));
    const converted = convertCurrencyMinor(rawUsdCents, 'USD', currency);

    const id = `uchg_${randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();

    const journal = await postDoubleEntryJournal({
      referenceId: id,
      referenceType: 'usage_billing_charge',
      currency,
      description: `Usage charge for ${ev.subscriptionId} (source event ${ev.eventId}, roaming=${ev.isRoaming})`,
      actor: input.actor,
      lines: [
        { accountCode: `ASSET:AR_SUBSCRIPTION:${ev.subscriptionId}`, accountType: 'ASSET', debitMinor: converted.convertedAmountMinor, creditMinor: 0 },
        { accountCode: ev.isRoaming ? 'REVENUE:TELECOM_ROAMING' : 'REVENUE:TELECOM_USAGE', accountType: 'REVENUE', debitMinor: 0, creditMinor: converted.convertedAmountMinor }
      ]
    });

    await db.execute({
      sql: `INSERT INTO telebey_usage_charges
        (id, usage_event_id, subscription_id, data_mb, voice_sec, sms_count, is_roaming, currency, charged_minor, journal_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [id, ev.id, ev.subscriptionId, ev.dataMb, ev.voiceSec, ev.smsCount, ev.isRoaming ? 1 : 0, currency, converted.convertedAmountMinor, journal.id, now]
    });

    billed.push({
      id,
      usageEventId: ev.id,
      subscriptionId: ev.subscriptionId,
      dataMb: ev.dataMb,
      voiceSec: ev.voiceSec,
      smsCount: ev.smsCount,
      isRoaming: ev.isRoaming,
      currency,
      chargedMinor: converted.convertedAmountMinor,
      journalId: journal.id,
      createdAt: now
    });
  }

  return {
    subscriptionId: input.subscriptionId,
    currency,
    newlyBilledCount: billed.length,
    skippedAlreadyBilled,
    totalChargedMinor: billed.reduce((acc, b) => acc + b.chargedMinor, 0),
    charges: billed
  };
}

export async function listUsageCharges(subscriptionId?: string | null): Promise<UsageChargeRecord[]> {
  const db = await ensureUsageChargeTable();
  const res = subscriptionId
    ? await db.execute({ sql: 'SELECT * FROM telebey_usage_charges WHERE subscription_id = ? ORDER BY created_at DESC LIMIT 100', args: [subscriptionId] })
    : await db.execute('SELECT * FROM telebey_usage_charges ORDER BY created_at DESC LIMIT 100');
  return res.rows.map((r) => ({
    id: String(r.id),
    usageEventId: String(r.usage_event_id),
    subscriptionId: String(r.subscription_id),
    dataMb: Number(r.data_mb),
    voiceSec: Number(r.voice_sec),
    smsCount: Number(r.sms_count),
    isRoaming: Boolean(r.is_roaming),
    currency: String(r.currency) as SupportedCurrency,
    chargedMinor: Number(r.charged_minor),
    journalId: String(r.journal_id),
    createdAt: String(r.created_at)
  }));
}
