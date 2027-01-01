# Disaster Recovery & Backup Integrity Engine

Implemented across `src/lib/server/backup.ts`, `src/lib/server/restore.ts`, and `src/lib/server/ops/drMonitor.ts` (`GET /api/v1/ops/dr`).

## Core DR Guarantees

1. **Client-Side Encryption Before Upload:** Every snapshot is encrypted with `age` (X25519 + ChaCha20-Poly1305) and signed with an Ed25519 manifest key before leaving the host. Compromised object storage cannot read customer data.
2. **Verify-Before-Success Rule:** A backup is **never** marked `state: 'good'` until `backup.ts` re-opens the encrypted archive in isolation and verifies all database tables, keyring metadata, and file checksums.
3. **Cross-Region Storage (IaC):** `infra/opentofu/main.tf` provisions versioned, SSE-AES256 encrypted buckets with public access blocked in both Singapore (`ap-southeast-1`) and Frankfurt (`eu-central-1`).
4. **Automated DR Alerting:** `drMonitor.ts` flags `BACKUP_KEY_MISSING`, `BACKUP_UNCONFIGURED`, `BACKUP_FAILED` (P0), `BACKUP_LATE` (P1), `BACKUP_SAME_DISK` (P2), and `DISK_CAPACITY_LOW` (P0/P1).

## Restoration Runbook (Isolated Verification First)

1. Provision a clean isolated staging host (never overwrite live data in place).
2. Download the latest verified snapshot (`.age` + `.sig`) from off-host S3/R2 storage.
3. Verify the Ed25519 signature against `signedBy` and decrypt using the offline `age` identity key.
4. Restore database and keyring (`restore.ts`), boot `telebey-core`, and confirm `GET /api/v1/health` returns `database: "ok"`.
5. Compare row counts and tamper-evident security log integrity (`GET /api/v1/ops/security` -> `tamperEvidentLogChainIntact: true`).
6. Only after staging restore succeeds and human approval is logged, cut over production traffic.
