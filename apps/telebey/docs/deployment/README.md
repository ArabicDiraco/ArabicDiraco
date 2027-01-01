# Telebey Deployment & Rollback Guide

## 1. Pre-Deployment Checklist

1. `pnpm -C apps/telebey check` returns **0 errors**.
2. `pnpm -C apps/telebey build` succeeds cleanly.
3. All automated test suites in `apps/telebey/tests/` pass 100%.
4. Secret scan confirms zero tokens, private keys, or live credentials in git.
5. Staging verification passes on `GET /api/v1/health`, `GET /api/v1/openapi.json`, `GET /api/v1/packages`, signed webhook test, and Prometheus scrape.
6. Explicit human approval granted before touching production.

## 2. Deployment Procedure (Staging → Production)

```bash
# Pull pinned release commit and build immutable container image
docker compose -f apps/telebey/infra/docker-compose.stack.yml build telebey-core

# Start updated container with healthcheck verification
docker compose -f apps/telebey/infra/docker-compose.stack.yml up -d telebey-core

# Verify readiness
curl -fsS https://telebey.com/api/v1/health | jq .
```

### Required Environment Variables (Injected via Host Secrets / Vault — Never Committed)
- `DATA_KEY` — AES-GCM encryption key for local database fields
- `SUPPLIER` — active telecom provider (`firsty` | `miragetel` | `telnyx` | `zetexa` | `sudarva` | `mock`)
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
- `PROVIDER_WEBHOOK_SECRET` (or per-provider `<PROVIDER>_WEBHOOK_SECRET`)
- `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`
- `METRICS_SCRAPE_TOKEN`
- `ORIGIN`, `PUBLIC_SITE_URL`, `AUTH_ISSUER`

## 3. Rollback Procedure (< 60 Seconds)

Because all database changes are additive and backward-compatible with `/api/telebey/*`, rolling back requires **no destructive database downgrade**:

```bash
# 1. Re-tag and start the previous known-good image
docker tag telebey-core:previous telebey-core:latest
docker compose -f apps/telebey/infra/docker-compose.stack.yml up -d --no-build telebey-core

# 2. Verify health endpoint recovers
curl -fsS https://telebey.com/api/v1/health

# 3. If SQLite snapshot restore is ever needed (encrypted backup)
# Restore from the pre-deploy backup taken by backup.ts before starting the previous container.
```

> **Production Safety Rule:** Never overwrite production secrets, never change production DNS, and never restart critical production services without an approved maintenance window.
