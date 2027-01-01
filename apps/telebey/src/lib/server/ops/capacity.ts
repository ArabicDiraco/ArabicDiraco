import { existsSync, statSync } from 'node:fs';
import os from 'node:os';
import { asyncQueueSummary } from '../core/jobQueue';
import { dbFile } from '../places';
import { getDb } from '../telebeyStore';
import { telemetrySnapshot } from '../telemetry';
import { diskState } from '../watch';

/**
 * Intelligent Capacity Management Engine (Next Level 03 — Section 7).
 * Persists real historical resource samples and generates data-driven forecasts & scaling recommendations.
 */

export interface CapacitySample {
  recordedAt: string;
  cpuLoadPct: number;
  memoryUsedPct: number;
  processRssMb: number;
  diskUsedPct: number;
  dbSizeBytes: number;
  httpRequestsTotal: number;
  httpAvgLatencyMs: number;
  queuePending: number;
  providerErrors: number;
}

export interface CapacityRecommendation {
  area: 'compute' | 'memory' | 'storage' | 'database' | 'caching' | 'scaling';
  priority: 'low' | 'medium' | 'high';
  title: string;
  rationale: string;
  suggestedAction: string;
}

let ready: Promise<unknown> | null = null;

async function ensureCapacityTable() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_capacity_samples (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          recorded_at TEXT NOT NULL,
          cpu_load_pct REAL NOT NULL,
          memory_used_pct REAL NOT NULL,
          process_rss_mb REAL NOT NULL,
          disk_used_pct REAL NOT NULL,
          db_size_bytes INTEGER NOT NULL,
          http_requests_total INTEGER NOT NULL,
          http_avg_latency_ms REAL NOT NULL,
          queue_pending INTEGER NOT NULL,
          provider_errors INTEGER NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_capacity_recorded ON telebey_capacity_samples (recorded_at DESC)'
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

export async function measureCurrentCapacity(): Promise<CapacitySample> {
  const cpus = Math.max(1, os.cpus().length);
  const load1m = os.loadavg()[0] ?? 0;
  const cpuLoadPct = Number(Math.min(100, (load1m / cpus) * 100).toFixed(1));

  const totalMem = Math.max(1, os.totalmem());
  const freeMem = os.freemem();
  const memoryUsedPct = Number((((totalMem - freeMem) / totalMem) * 100).toFixed(1));
  const processRssMb = Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1));

  let diskUsedPct = 0;
  try {
    const d = diskState();
    diskUsedPct = d.size > 0 ? Number((((d.size - d.free) / d.size) * 100).toFixed(1)) : 0;
  } catch {
    diskUsedPct = 0;
  }

  let dbSizeBytes = 0;
  const file = dbFile();
  if (file && existsSync(file)) {
    try {
      dbSizeBytes = statSync(file).size;
    } catch {
      dbSizeBytes = 0;
    }
  }

  const tel = telemetrySnapshot();
  const queue = await asyncQueueSummary();

  return {
    recordedAt: new Date().toISOString(),
    cpuLoadPct,
    memoryUsedPct,
    processRssMb,
    diskUsedPct,
    dbSizeBytes,
    httpRequestsTotal: tel.httpRequestsTotal,
    httpAvgLatencyMs: tel.httpAvgDurationMs,
    queuePending: queue.counts.pending ?? 0,
    providerErrors: tel.providerErrors
  };
}

export async function recordCapacitySample(): Promise<CapacitySample> {
  const db = await ensureCapacityTable();
  const sample = await measureCurrentCapacity();
  await db.execute({
    sql: `INSERT INTO telebey_capacity_samples
      (recorded_at, cpu_load_pct, memory_used_pct, process_rss_mb, disk_used_pct, db_size_bytes, http_requests_total, http_avg_latency_ms, queue_pending, provider_errors)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      sample.recordedAt,
      sample.cpuLoadPct,
      sample.memoryUsedPct,
      sample.processRssMb,
      sample.diskUsedPct,
      sample.dbSizeBytes,
      sample.httpRequestsTotal,
      sample.httpAvgLatencyMs,
      sample.queuePending,
      sample.providerErrors
    ]
  });
  return sample;
}

export async function capacityForecastReport(recordNow = true) {
  const db = await ensureCapacityTable();
  const current = recordNow ? await recordCapacitySample() : await measureCurrentCapacity();

  const res = await db.execute('SELECT * FROM telebey_capacity_samples ORDER BY id DESC LIMIT 120');
  const history: CapacitySample[] = res.rows
    .map((r) => ({
      recordedAt: String(r.recorded_at),
      cpuLoadPct: Number(r.cpu_load_pct),
      memoryUsedPct: Number(r.memory_used_pct),
      processRssMb: Number(r.process_rss_mb),
      diskUsedPct: Number(r.disk_used_pct),
      dbSizeBytes: Number(r.db_size_bytes),
      httpRequestsTotal: Number(r.http_requests_total),
      httpAvgLatencyMs: Number(r.http_avg_latency_ms),
      queuePending: Number(r.queue_pending),
      providerErrors: Number(r.provider_errors)
    }))
    .reverse();

  const avg = (arr: number[]) => (arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1)) : 0);
  const first = history[0] ?? current;
  const last = history[history.length - 1] ?? current;
  const spanHours = Math.max(1 / 60, (Date.parse(last.recordedAt) - Date.parse(first.recordedAt)) / 3_600_000);
  const dbGrowthBytesPerDay = history.length >= 2 ? Math.max(0, Math.round(((last.dbSizeBytes - first.dbSizeBytes) / spanHours) * 24)) : 0;

  const avgCpu = avg(history.map((h) => h.cpuLoadPct));
  const avgMem = avg(history.map((h) => h.memoryUsedPct));
  const avgDisk = avg(history.map((h) => h.diskUsedPct));
  const avgLatency = avg(history.map((h) => h.httpAvgLatencyMs));

  const recommendations: CapacityRecommendation[] = [];
  if (current.diskUsedPct >= 80 || avgDisk >= 80) {
    recommendations.push({
      area: 'storage',
      priority: current.diskUsedPct >= 90 ? 'high' : 'medium',
      title: 'Expand persistent volume or tighten off-host backup retention',
      rationale: `Measured disk utilization is ${current.diskUsedPct}% (historical average ${avgDisk}%).`,
      suggestedAction: 'Request Level 3 approval to expand EBS/disk volume and verify S3/R2 snapshot sync.'
    });
  }
  if (current.memoryUsedPct >= 85 || current.processRssMb >= 768) {
    recommendations.push({
      area: 'memory',
      priority: 'high',
      title: 'Increase container memory reservation and inspect V8 heap trend',
      rationale: `Host RAM is ${current.memoryUsedPct}% and telebey-core RSS is ${current.processRssMb} MB.`,
      suggestedAction: 'Raise Docker/OpenTofu memory limit and profile cache size under load.'
    });
  }
  if (current.cpuLoadPct >= 75 || avgCpu >= 70) {
    recommendations.push({
      area: 'scaling',
      priority: 'high',
      title: 'Introduce horizontal replica behind Kong / Traefik load balancer',
      rationale: `Measured CPU load is ${current.cpuLoadPct}% (average ${avgCpu}%).`,
      suggestedAction: 'Move primary database to PostgreSQL 16 + PgBouncer and add a second stateless telebey-core node.'
    });
  }
  if (avgLatency >= 300) {
    recommendations.push({
      area: 'caching',
      priority: 'medium',
      title: 'Offload hot read routes to Valkey/Redis cache',
      rationale: `Average HTTP latency is ${avgLatency}ms across ${history.length} samples.`,
      suggestedAction: 'Enable shared Valkey cache for /api/v1/packages and public SSR catalog pages.'
    });
  }
  if (recommendations.length === 0) {
    recommendations.push({
      area: 'compute',
      priority: 'low',
      title: 'Capacity within optimal operating envelope',
      rationale: `CPU ${current.cpuLoadPct}%, RAM ${current.memoryUsedPct}%, Disk ${current.diskUsedPct}%, Avg Latency ${avgLatency}ms.`,
      suggestedAction: 'Maintain current single-region footprint until sustained load exceeds 65% CPU or 250 RPS.'
    });
  }

  return {
    measuredAt: current.recordedAt,
    sampleCount: history.length,
    current,
    averages: {
      cpuLoadPct: avgCpu,
      memoryUsedPct: avgMem,
      diskUsedPct: avgDisk,
      httpAvgLatencyMs: avgLatency
    },
    forecasts: {
      projectedDbBytes7d: current.dbSizeBytes + dbGrowthBytesPerDay * 7,
      projectedDbBytes30d: current.dbSizeBytes + dbGrowthBytesPerDay * 30,
      dbGrowthBytesPerDay,
      estimatedRequestsPerMinute: Number(((current.httpRequestsTotal / Math.max(1, telemetrySnapshot().uptimeSeconds)) * 60).toFixed(2))
    },
    recommendations
  };
}
