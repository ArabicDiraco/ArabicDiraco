import { randomUUID } from 'node:crypto';
import { getDb } from '../telebeyStore';

/**
 * Persistent asynchronous job queue with exponential backoff retries and Dead-Letter Queue (Stage B).
 * Uses a RabbitMQ-compatible topic/handler contract so Stage 2 can switch the transport to RabbitMQ
 * without changing any business callers.
 */

export type AsyncJobTopic =
  | 'sim.activate'
  | 'esim.provision'
  | 'payment.notify'
  | 'provider.callback'
  | 'customer.notify'
  | 'usage.sync'
  | 'subscription.update';

export interface AsyncJobRecord {
  id: string;
  topic: AsyncJobTopic;
  correlationId: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'processing' | 'done' | 'dead_letter';
  attempts: number;
  maxAttempts: number;
  nextRunAt: string;
  lastError: string;
  createdAt: string;
  updatedAt: string;
}

type JobHandler = (job: AsyncJobRecord) => Promise<void>;

const handlers = new Map<AsyncJobTopic, JobHandler>();
let tableReady: Promise<unknown> | null = null;

async function ensureQueueTable() {
  const db = await getDb();
  tableReady ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_async_jobs (
          id TEXT PRIMARY KEY,
          topic TEXT NOT NULL,
          correlation_id TEXT NOT NULL DEFAULT '',
          idempotency_key TEXT NOT NULL DEFAULT '',
          payload_json TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          attempts INTEGER NOT NULL DEFAULT 0,
          max_attempts INTEGER NOT NULL DEFAULT 4,
          next_run_at TEXT NOT NULL,
          last_error TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_async_jobs_due ON telebey_async_jobs (status, next_run_at)',
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_telebey_async_jobs_idem ON telebey_async_jobs (topic, idempotency_key) WHERE idempotency_key <> ''"
      ],
      'write'
    )
    .catch((err) => {
      tableReady = null;
      throw err;
    });
  await tableReady;
  return db;
}

export function registerJobHandler(topic: AsyncJobTopic, handler: JobHandler): void {
  handlers.set(topic, handler);
}

export async function enqueueAsyncJob(input: {
  topic: AsyncJobTopic;
  payload: Record<string, unknown>;
  correlationId?: string;
  idempotencyKey?: string;
  maxAttempts?: number;
}): Promise<{ jobId: string; duplicate: boolean }> {
  const db = await ensureQueueTable();
  const id = `job_${randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  const idem = (input.idempotencyKey ?? '').trim().slice(0, 128);
  const maxAttempts = Math.max(1, Math.min(8, input.maxAttempts ?? 4));

  if (idem) {
    const existing = await db.execute({
      sql: 'SELECT id FROM telebey_async_jobs WHERE topic = ? AND idempotency_key = ?',
      args: [input.topic, idem]
    });
    if (existing.rows[0]) {
      return { jobId: String(existing.rows[0].id), duplicate: true };
    }
  }

  await db.execute({
    sql: `INSERT INTO telebey_async_jobs
      (id, topic, correlation_id, idempotency_key, payload_json, status, attempts, max_attempts, next_run_at, last_error, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'pending', 0, ?, ?, '', ?, ?)`,
    args: [id, input.topic, (input.correlationId ?? '').slice(0, 80), idem, JSON.stringify(input.payload), maxAttempts, now, now, now]
  });

  return { jobId: id, duplicate: false };
}

export async function processDueAsyncJobs(limit = 20): Promise<{ processed: number; succeeded: number; failed: number; deadLettered: number }> {
  const db = await ensureQueueTable();
  const nowIso = new Date().toISOString();
  const rows = (
    await db.execute({
      sql: "SELECT * FROM telebey_async_jobs WHERE status = 'pending' AND next_run_at <= ? ORDER BY created_at ASC LIMIT ?",
      args: [nowIso, limit]
    })
  ).rows;

  let processed = 0;
  let succeeded = 0;
  let failed = 0;
  let deadLettered = 0;

  for (const r of rows) {
    const id = String(r.id);
    const claimed = await db.execute({
      sql: "UPDATE telebey_async_jobs SET status = 'processing', attempts = attempts + 1, updated_at = ? WHERE id = ? AND status = 'pending'",
      args: [new Date().toISOString(), id]
    });
    if (claimed.rowsAffected !== 1) continue;

    processed++;
    const job: AsyncJobRecord = {
      id,
      topic: String(r.topic) as AsyncJobTopic,
      correlationId: String(r.correlation_id ?? ''),
      idempotencyKey: String(r.idempotency_key ?? ''),
      payload: JSON.parse(String(r.payload_json || '{}')),
      status: 'processing',
      attempts: Number(r.attempts) + 1,
      maxAttempts: Number(r.max_attempts),
      nextRunAt: String(r.next_run_at),
      lastError: String(r.last_error ?? ''),
      createdAt: String(r.created_at),
      updatedAt: new Date().toISOString()
    };

    const handler = handlers.get(job.topic);
    try {
      if (!handler) {
        // Default safe no-op completion when no custom subscriber is attached yet
        await db.execute({
          sql: "UPDATE telebey_async_jobs SET status = 'done', last_error = '', updated_at = ? WHERE id = ?",
          args: [new Date().toISOString(), id]
        });
      } else {
        await handler(job);
        await db.execute({
          sql: "UPDATE telebey_async_jobs SET status = 'done', last_error = '', updated_at = ? WHERE id = ?",
          args: [new Date().toISOString(), id]
        });
      }
      succeeded++;
    } catch (err) {
      failed++;
      const msg = (err instanceof Error ? err.message : String(err)).slice(0, 500);
      const isDead = job.attempts >= job.maxAttempts;
      if (isDead) deadLettered++;
      const delayMs = Math.min(60_000, 500 * Math.pow(3, job.attempts - 1));
      const nextRun = new Date(Date.now() + delayMs).toISOString();
      await db.execute({
        sql: 'UPDATE telebey_async_jobs SET status = ?, next_run_at = ?, last_error = ?, updated_at = ? WHERE id = ?',
        args: [isDead ? 'dead_letter' : 'pending', nextRun, msg, new Date().toISOString(), id]
      });
    }
  }

  return { processed, succeeded, failed, deadLettered };
}

export async function asyncQueueSummary() {
  const db = await ensureQueueTable();
  const res = await db.execute('SELECT status, COUNT(*) AS c FROM telebey_async_jobs GROUP BY status');
  const counts: Record<string, number> = { pending: 0, processing: 0, done: 0, dead_letter: 0 };
  for (const r of res.rows) counts[String(r.status)] = Number(r.c);
  const recentDead = (
    await db.execute("SELECT id, topic, attempts, last_error, updated_at FROM telebey_async_jobs WHERE status = 'dead_letter' ORDER BY updated_at DESC LIMIT 10")
  ).rows.map((r) => ({
    id: String(r.id),
    topic: String(r.topic),
    attempts: Number(r.attempts),
    lastError: String(r.last_error ?? ''),
    updatedAt: String(r.updated_at)
  }));
  return { counts, recentDead };
}
