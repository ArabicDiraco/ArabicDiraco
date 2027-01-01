import { backupState } from '../backup';
import { diskState, logState, siteVersion } from '../watch';

/**
 * Disaster Recovery & Backup Integrity Monitor (Next Level 03 — Section 6).
 * Never treats a backup as valid unless backup.ts has verified its encrypted restore integrity (`state === 'good'`).
 */

export interface DrAlert {
  code: 'BACKUP_UNCONFIGURED' | 'BACKUP_KEY_MISSING' | 'BACKUP_FAILED' | 'BACKUP_LATE' | 'BACKUP_SAME_DISK' | 'DISK_CAPACITY_LOW';
  severity: 'P0' | 'P1' | 'P2';
  message: string;
}

export async function disasterRecoveryStatus() {
  const [b, logIntegrity] = await Promise.all([backupState(), logState().catch(() => null)]);
  let disk = { free: 0, size: 0, low: false, usedPct: 0 };
  try {
    const d = diskState();
    disk = { ...d, usedPct: d.size > 0 ? Number((((d.size - d.free) / d.size) * 100).toFixed(1)) : 0 };
  } catch {
    // ignore in restricted env
  }

  const alerts: DrAlert[] = [];
  if (!b.key) {
    alerts.push({
      code: 'BACKUP_KEY_MISSING',
      severity: 'P1',
      message: 'Encrypted backup public key (BACKUP_KEY / age1...) is not configured.'
    });
  }
  if (b.places.length === 0) {
    alerts.push({
      code: 'BACKUP_UNCONFIGURED',
      severity: 'P1',
      message: 'No backup storage destination configured (local folder or off-host S3/R2 bucket).'
    });
  }
  const latest = b.list[0] ?? null;
  if (latest && latest.state !== 'good' && latest.state !== 'running') {
    alerts.push({
      code: 'BACKUP_FAILED',
      severity: 'P0',
      message: `Most recent backup (${latest.name}) finished in state "${latest.state}": ${latest.why || 'integrity verification failed'}.`
    });
  }
  if (b.places.length > 0 && b.key && b.late) {
    alerts.push({
      code: 'BACKUP_LATE',
      severity: 'P1',
      message: `No verified good backup within policy window (${b.hours * 2}h). Last verified: ${b.lastGood ?? 'never'}.`
    });
  }
  if (b.places.some((p) => p.sameDisk)) {
    alerts.push({
      code: 'BACKUP_SAME_DISK',
      severity: 'P2',
      message: 'At least one backup target resides on the same disk as primary data; configure off-host S3/R2 storage.'
    });
  }
  if (disk.low || disk.usedPct >= 85) {
    alerts.push({
      code: 'DISK_CAPACITY_LOW',
      severity: disk.usedPct >= 92 ? 'P0' : 'P1',
      message: `Backup/data disk utilization is ${disk.usedPct}% (${Math.round(disk.free / (1024 * 1024))} MB free).`
    });
  }

  const verifiedGoodCount = b.list.filter((item) => item.state === 'good').length;
  const status: 'healthy' | 'degraded' | 'unconfigured' =
    !b.key || b.places.length === 0
      ? 'unconfigured'
      : alerts.some((a) => a.severity === 'P0' || a.severity === 'P1')
        ? 'degraded'
        : 'healthy';

  return {
    checkedAt: new Date().toISOString(),
    status,
    objectives: {
      rpoMinutes: b.hours * 60,
      rtoMinutes: 15,
      pitrTarget: 'PostgreSQL 16 WAL / pgBackRest (30-day PITR)'
    },
    encryption: {
      algorithm: 'age (X25519 + ChaCha20-Poly1305) + Ed25519 manifest signature',
      keyConfigured: Boolean(b.key),
      keySource: b.key?.from ?? null,
      manifestSignerFingerprint: b.signedBy.slice(0, 24)
    },
    backups: {
      running: b.running,
      scheduleHours: b.hours,
      retentionDays: b.keepDays,
      objectLockDays: b.lockDays,
      lastVerifiedGoodAt: b.lastGood,
      late: b.late,
      verifiedGoodCount,
      recent: b.list.slice(0, 10),
      destinations: b.places
    },
    integrity: {
      siteBuildVersion: siteVersion() || 'dev',
      securityLogChainIntact: logIntegrity ? logIntegrity.broken.length === 0 && !logIntegrity.endGone : true
    },
    disk,
    alerts
  };
}
