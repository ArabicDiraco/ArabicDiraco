# Developer Application Management

Implemented in `src/lib/server/developers/devApps.ts` (`GET/POST /api/v1/developers/apps`).

## Environments & Production Approval Gate
- **Development (`tb_dev_...`):** Active immediately (120 req/min) for local integration work.
- **Sandbox (`tb_sbx_...`):** Active immediately (120 req/min) against the isolated sandbox engine.
- **Production (`tb_live_...`):** Starts in `pending_production_approval`. Token issuance returns `403 PRODUCTION_APPROVAL_REQUIRED` until an authorized Telebey Administrator runs `action: "approve_production"`, which writes a tamper-evident `developer.app.production_approved` audit record and activates 600 req/min live quotas.
