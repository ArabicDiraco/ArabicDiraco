import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { getDb } from '../telebeyStore';

/**
 * Real-Time Telecom Event Bus & Persistent Event Stream (Next Level 04 — Section 10).
 * Zero external broker dependency: combines Node EventEmitter (live SSE push) with
 * SQLite persistence (`telebey_realtime_events`) for deduplication, replay, and auditability.
 */

export type RealtimeTopic =
  | 'subscription.updated'
  | 'esim.provisioned'
  | 'usage.updated'
  | 'provider.status'
  | 'payment.updated'
  | 'webhook.received'
  | 'customer.notification';

export interface RealtimeEvent {
  id: string;
  eventKey: string;
  topic: RealtimeTopic;
  ownerScope: string; // userId, partnerId, or 'admin'
  entityId: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

const emitter = new EventEmitter();
emitter.setMaxListeners(200);

let ready: Promise<unknown> | null = null;

async function ensureRealtimeTable() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_realtime_events (
          id TEXT PRIMARY KEY,
          event_key TEXT NOT NULL UNIQUE,
          topic TEXT NOT NULL,
          owner_scope TEXT NOT NULL,
          entity_id TEXT NOT NULL DEFAULT '',
          payload_json TEXT NOT NULL,
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_realtime_scope ON telebey_realtime_events (owner_scope, created_at DESC)',
        'CREATE INDEX IF NOT EXISTS idx_telebey_realtime_topic ON telebey_realtime_events (topic, created_at DESC)'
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

/** Publishes a deduplicated real-time telecom event and notifies live SSE subscribers. */
export async function publishRealtimeEvent(input: {
  topic: RealtimeTopic;
  ownerScope: string;
  entityId?: string;
  eventKey?: string;
  payload: Record<string, unknown>;
}): Promise<{ event: RealtimeEvent; deduplicated: boolean }> {
  const db = await ensureRealtimeTable();
  const eventKey = (input.eventKey ?? `${input.topic}:${input.entityId ?? ''}:${randomUUID()}`).slice(0, 160);

  const existing = await db.execute({ sql: 'SELECT * FROM telebey_realtime_events WHERE event_key = ?', args: [eventKey] });
  if (existing.rows[0]) {
    const r = existing.rows[0];
    return {
      deduplicated: true,
      event: {
        id: String(r.id),
        eventKey: String(r.event_key),
        topic: String(r.topic) as RealtimeTopic,
        ownerScope: String(r.owner_scope),
        entityId: String(r.entity_id ?? ''),
        payload: JSON.parse(String(r.payload_json ?? '{}')) as Record<string, unknown>,
        createdAt: String(r.created_at)
      }
    };
  }

  const event: RealtimeEvent = {
    id: `rt_${randomUUID().slice(0, 12)}`,
    eventKey,
    topic: input.topic,
    ownerScope: input.ownerScope,
    entityId: input.entityId ?? '',
    payload: input.payload,
    createdAt: new Date().toISOString()
  };

  await db.execute({
    sql: `INSERT INTO telebey_realtime_events (id, event_key, topic, owner_scope, entity_id, payload_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [event.id, event.eventKey, event.topic, event.ownerScope, event.entityId, JSON.stringify(event.payload), event.createdAt]
  });

  emitter.emit('event', event);
  return { event, deduplicated: false };
}

export async function listRealtimeEvents(opts: {
  ownerScope?: string;
  topic?: RealtimeTopic;
  since?: string;
  limit?: number;
}): Promise<RealtimeEvent[]> {
  const db = await ensureRealtimeTable();
  const clauses: string[] = [];
  const args: (string | number)[] = [];
  if (opts.ownerScope && opts.ownerScope !== '*') {
    clauses.push('owner_scope = ?');
    args.push(opts.ownerScope);
  }
  if (opts.topic) {
    clauses.push('topic = ?');
    args.push(opts.topic);
  }
  if (opts.since) {
    clauses.push('created_at > ?');
    args.push(opts.since);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = Math.min(Math.max(opts.limit ?? 40, 1), 200);
  args.push(limit);

  const res = await db.execute({
    sql: `SELECT * FROM telebey_realtime_events ${where} ORDER BY created_at DESC LIMIT ?`,
    args
  });

  return res.rows.map((r) => ({
    id: String(r.id),
    eventKey: String(r.event_key),
    topic: String(r.topic) as RealtimeTopic,
    ownerScope: String(r.owner_scope),
    entityId: String(r.entity_id ?? ''),
    payload: JSON.parse(String(r.payload_json ?? '{}')) as Record<string, unknown>,
    createdAt: String(r.created_at)
  }));
}

export function subscribeRealtime(listener: (event: RealtimeEvent) => void): () => void {
  emitter.on('event', listener);
  return () => emitter.off('event', listener);
}
