# Telebey Global Catalog Deployment & Operations Guide

## Production Topology

- **Telebey Core & Catalog API (`apps/telebey`)**: Deployed on AWS Singapore EC2 (`telebey.com`, `telebey.service` behind Nginx TLS + strict `.telebey.com` host lock).
- **Database**: Persistent libSQL/SQLite database in `/opt/telebey/data/telebey.db` (non-destructive additive schema migrations run automatically on first catalog access; always back up `/opt/telebey/data` before deployments).
- **Media Storage**: Stored on disk under `/opt/telebey/data/catalog-media` (overrideable via `TELEBEY_DATA_DIR`), served through `/api/telebey/catalog/media/[id]?fmt=webp|avif|thumb|orig` with `X-Robots-Tag: noai, noimageai` and `Content-Disposition: inline`. Ready for drop-in S3-compatible object storage mirroring.
- **Admin Panel (`apps/admin`)**: Deployed on Netlify (`https://admin.telebey.com`, `NITRO_PRESET=netlify`), proxying `/api/telebey/*` to `https://telebey.com` with HMAC `ADMIN_LINK_SECRET` + Diraco Admin Bearer + second-step verification.

## Verification & Smoke Checks

```bash
# 1. Run Global Catalog automated unit & live Open Icecat tests
node --test apps/telebey/tests/global-catalog.test.mjs

# 2. Build Telebey Core and Admin Panel
pnpm -C apps/telebey run build
NITRO_PRESET=netlify pnpm -C apps/admin run build

# 3. Verify live production endpoints
curl -sS https://telebey.com/api/v1/catalog | head -c 400
```

## Backup Before Deployment

Always back up `/opt/telebey/data/telebey.db` on EC2 before restarting `telebey.service`:

```bash
mkdir -p /opt/telebey/backups
cp -p /opt/telebey/data/telebey.db "/opt/telebey/backups/telebey-$(date +%Y%m%d-%H%M%S).db"
```
