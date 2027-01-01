# Telebey Unified API Documentation (`/api/v1`)

All Telebey applications (Website, iOS, Android, Admin Dashboard) communicate through `/api/v1/*`.
The live machine-readable **OpenAPI 3.1** specification is served at `GET /api/v1/openapi.json`.

## Standard Envelopes & Headers

- Every response includes `X-Request-Id` (echoed from caller or UUID-generated) and `X-API-Version: v1`.
- **Success envelope:**
  ```json
  {
    "ok": true,
    "data": {},
    "meta": {
      "requestId": "req-...",
      "version": "v1",
      "timestamp": "2026-12-29T19:00:00.000Z"
    }
  }
  ```
- **Error envelope:**
  ```json
  {
    "ok": false,
    "error": {
      "code": "FORBIDDEN",
      "message": "Permission 'admin.read' is required."
    },
    "meta": { "requestId": "req-...", "version": "v1", "timestamp": "..." }
  }
  ```

## Domain Endpoint Catalogue

| Domain | Endpoints | Auth / Role | Purpose |
| --- | --- | --- | --- |
| Auth | `GET/POST /api/v1/auth` | Public / Customer / Admin | Session status, login/logout proxy, token/device session metadata |
| Users | `GET/PATCH /api/v1/users` | Customer (`CUSTOMER`+) | Authenticated user profile and preferences |
| Accounts | `GET /api/v1/accounts` | Customer (`CUSTOMER`+) | Account summary, linked devices, active lines, billing status |
| Subscriptions | `GET /api/v1/subscriptions` | Customer (`CUSTOMER`+) | Active/historical subscriptions and plan assignments |
| eSIM | `GET/POST /api/v1/esim` | Customer (`CUSTOMER`+) | eSIM profiles, LPA/QR provisioning payload, async provisioning request |
| SIM | `GET/POST /api/v1/sim` | Customer (`CUSTOMER`+) | Physical SIM status and async activation trigger (`sim.activate`) |
| Numbers | `GET /api/v1/numbers` | Customer (`CUSTOMER`+) | Assigned MSISDNs and number portability status |
| Packages | `GET /api/v1/packages` | Public | Published UAE, Saudi Arabia, GCC, Europe, and Travel data packages |
| Usage | `GET /api/v1/usage` | Customer (`CUSTOMER`+) | Data consumption metrics and sync triggers |
| Billing | `GET /api/v1/billing` | Customer (`CUSTOMER`+) | Invoices, receipts, billing summary |
| Payments | `GET/POST /api/v1/payments` | Public (GET methods) / Customer (POST) | Payment methods, idempotent Stripe checkout creation (`Idempotency-Key`) |
| Providers | `GET /api/v1/providers` | Admin (`providers.read`) | Active provider, capability map, live health checks, SPN verification gate |
| Provider Webhooks | `POST /api/v1/providers/webhooks/:provider` | HMAC-SHA256 Signed | Centralized verified webhook ingestion with replay guard & deduplication |
| Notifications | `GET/POST /api/v1/notifications` | Customer (`CUSTOMER`+) | Notification feed and device push-token registration (iOS APNs / Android FCM) |
| Admin | `GET/POST /api/v1/admin` | Admin (`admin.read` / `admin.write`) | RBAC matrix, circuit breakers, async queue & DLQ stats, webhook stats, job processing |
| Platform Health | `GET /api/v1/health`, `GET /api/v1/metrics` | Public / Bearer Scrape Token | Liveness/readiness probe and Prometheus metrics exposition |

## API Gateway Routing (Kong Gateway)

Declarative DB-less configuration lives in `infra/kong/kong.yml`:
- Routes `/api/v1/*` and `/api/telebey/*` to `telebey-core:3006`
- Routes `/webhooks/*` to `telebey-social:8090`
- Enforces `correlation-id`, `rate-limiting`, `request-size-limiting`, `cors`, `prometheus`, and `ip-restriction` on `/api/v1/admin` and `/api/v1/metrics`.

## Backward Compatibility

Legacy `/api/telebey/*` endpoints remain operational with zero breaking changes while web and mobile clients migrate to `/api/v1/*`.
