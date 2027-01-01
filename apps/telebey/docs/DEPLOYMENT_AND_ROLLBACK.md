# Telebey — Deployment, Server Hardening & Rollback Runbook

This runbook covers Docker Compose deployment, environment separation (`development`, `staging`, `production`), TLS termination, firewall hardening, automated backups, monitoring, and fast rollback for **Telebey Core** (`apps/telebey`) and **Telebey Social** (`apps/telebey-social`).

---

## 1. Environment Separation

| Environment | Domain | Stripe Mode | eSIM Provider | Social Chatbot |
| --- | --- | --- | --- | --- |
| **Development** | `localhost:3006` / `localhost:3008` | Test keys (`sk_test_...`) | Firsty Sandbox (`firsty`) | `TEST_MODE=true` |
| **Staging** | `staging.telebey.com` | Test keys (`sk_test_...`) | Firsty Sandbox / Provider Test | `TEST_MODE=true` |
| **Production** | `telebey.com` / `api.telebey.com` / `social.telebey.com` | Live keys (only after sign-off) | Verified provider + Dubai SPN check | `TEST_MODE=false` (after DM proof) |

Never share `.env`, `SESSION_SECRET`, `DATA_KEY`, `ADMIN_LINK_SECRET`, or Stripe keys between Staging and Production.

---

## 2. Server Hardening Checklist (AWS EC2 — Singapore Primary, Stockholm & Frankfurt Secondary)

1. **Firewall / AWS Security Groups**:
   - Allow inbound **TCP 80** (HTTP → HTTPS redirect) and **TCP 443** (HTTPS / HTTP3) from `0.0.0.0/0` (or Cloudflare IP ranges only when proxied).
   - Restrict **SSH (22)** to admin bastion/VPN IP only (key-based auth only; `PasswordAuthentication no`).
   - **Never** expose ports `3006` (Telebey Core), `3008` (Social), `9090` (Prometheus), `3000` (Grafana), or `5432` (PostgreSQL) publicly — keep them on the internal Docker `telebey_internal` network!
2. **OS & Docker Hardening**:
   - Enable unattended security updates (`unattended-upgrades`).
   - Store `.env` files at `chmod 600` owned by root/deploy user; never commit `.env` to git.
   - Containers run as non-root (`USER node` / `USER telebey`), with log rotation (`max-size: 10m`, `max-file: 5`) and Docker healthchecks.
3. **Secrets**:
   - Use server-side env files (`chmod 600`) for Stage 1 and migrate to **AWS Secrets Manager** or self-hosted **Infisical** for Stage 2.

---

## 3. Deploying the Stack (Traefik + Telebey Core + Social + Prometheus + Grafana + Loki)

From `apps/telebey/infra/`:

```bash
# 1. Verify .env files exist (chmod 600) and pass secret scan
chmod 600 /opt/telebey/.env /opt/telebey-social/.env

# 2. Tag current live images for instant rollback before building new ones
docker tag telebey-core:live telebey-core:previous 2>/dev/null || true
docker tag telebey-social:live telebey-social:previous 2>/dev/null || true

# 3. Take an on-demand encrypted backup BEFORE deploying
# (Or trigger via Admin > Backups / POST /api/admin/backup)
docker compose -f docker-compose.stack.yml build --pull
docker tag telebey-core:latest telebey-core:live
docker tag telebey-social:latest telebey-social:live

# 4. Zero-downtime rolling recreate
docker compose -f docker-compose.stack.yml up -d --remove-orphans

# 5. Verify health checks
curl -fsS https://telebey.com/api/v1/health | jq .
curl -fsS https://social.telebey.com/health | jq .
```

---

## 4. Instant Rollback Procedure (< 60 Seconds)

If a release causes elevated 5xx errors, failed health checks, or regressions:

```bash
cd /opt/telebey/infra

# 1. Restore previous known-good container tags
docker tag telebey-core:previous telebey-core:live
docker tag telebey-social:previous telebey-social:live

# 2. Restart containers without rebuilding
docker compose -f docker-compose.stack.yml up -d --no-build

# 3. Verify health recovery
curl -fsS https://telebey.com/api/v1/health
curl -fsS https://social.telebey.com/health
```

### Database Disaster Recovery (Encrypted Backup Restore)
Telebey Core automatically takes encrypted `age` + `tar` backups via `backup.ts`. To restore on a fresh host:
```bash
# Verify archive integrity first (never overwrites existing data)
node build/restore.js --check --key /secure/backup.key --place /backups

# Restore into clean directory
node build/restore.js --key /secure/backup.key --place /backups
```
All customer sessions are intentionally cleared on restore so users re-authenticate cleanly.
