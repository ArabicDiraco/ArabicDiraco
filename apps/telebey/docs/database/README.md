# Telebey Database Architecture & PostgreSQL Migration Plan

## 1. Current State (Optimized Encrypted SQLite)

The active runtime database (`src/lib/server/db.ts`) uses SQLite with application-layer AES-GCM encryption (`DATA_KEY`) for sensitive customer fields:
- Tuned with `PRAGMA synchronous = NORMAL`, `PRAGMA temp_store = MEMORY`, and `PRAGMA cache_size = -16000` (16 MB RAM page cache).
- **Important:** `journal_mode = WAL` is intentionally **not** enabled on the encrypted single-file database so atomic `copyDb()` backups and cross-key `restore.ts` migrations remain 100% deterministic with zero orphaned `-wal` files.
- Indexed across 11 hot lookup columns (users, orders, sims, devices, idempotency keys, async jobs, webhook events).

## 2. Target Production Schema: PostgreSQL 16 (9 Logical Domains)

Non-destructive migration script: `infra/migrations/postgres/0001_telebey_domains.sql`.

| Schema | Core Tables |
| --- | --- |
| `identity` | `users`, `roles`, `user_roles`, `device_sessions` |
| `customers` | `accounts`, `kyc_profiles` |
| `subscriptions` | `packages`, `subscriptions` |
| `telecom` | `sim_cards`, `esim_profiles`, `phone_numbers`, `usage_records` |
| `billing` | `invoices`, `invoice_items` |
| `payments` | `payment_transactions`, `idempotency_keys` |
| `providers` | `provider_configs`, `webhook_events` |
| `notifications` | `notifications`, `push_tokens` |
| `administration` | `audit_logs`, `async_jobs` |

## 3. Connection Pooling, Backups & Recovery

- **Pooling:** Deploy PgBouncer in transaction pooling mode (`default_pool_size = 25`, `max_client_conn = 500`) between `telebey-core` and PostgreSQL 16.
- **Automated Backups:**
  - Encrypted SQLite: scheduled atomic snapshot via `backup.ts` shipped to off-host S3/R2 encrypted bucket.
  - PostgreSQL 16: continuous WAL archiving (`pgBackRest` or managed Neon/RDS PITR) with 30-day Point-in-Time Recovery and daily restore drills in staging.
- **Data Protection:** PII columns (`email`, `msisdn`, `iccid`, `lpa_code`) are encrypted at rest and never exposed in logs or error payloads.

## 4. Non-Destructive Migration Procedure

1. Provision PostgreSQL 16 in staging and apply `0001_telebey_domains.sql` (uses `CREATE SCHEMA IF NOT EXISTS` / `CREATE TABLE IF NOT EXISTS` — zero destructive statements).
2. Enable dual-write verification in staging and compare row counts + checksums against SQLite.
3. Obtain explicit production approval before cutover.
4. Keep the SQLite snapshot frozen and mounted read-only for immediate rollback.
