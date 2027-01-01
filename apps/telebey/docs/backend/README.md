# Telebey Central Backend Core

The backend core lives in `apps/telebey/src/lib/server/` and acts as the single source of truth for accounts, authentication, subscriptions, SIM/eSIM provisioning, billing, payments, usage, notifications, provider adapters, and administration.

## Core Modules

| Module | File | Responsibility |
| --- | --- | --- |
| API Envelope & Auth Helpers | `src/lib/server/apiV1.ts` | Standardized `v1Ok` / `v1Error` envelopes, `X-Request-Id` correlation IDs, `X-API-Version: v1`, customer & admin auth helpers |
| RBAC & Permissions | `src/lib/server/core/rbac.ts` | 7 canonical roles and 24 least-privilege permissions (`canLocals`, `hasPermission`, `rbacMatrixSummary`) |
| Resilience | `src/lib/server/core/resilience.ts` | Per-dependency circuit breakers (`CLOSED`/`OPEN`/`HALF_OPEN`) and retry wrapper |
| Async Job Queue + DLQ | `src/lib/server/core/jobQueue.ts` | Persistent SQLite job queue (`telebey_async_jobs`) with exponential backoff and dead-lettering |
| Webhook Engine | `src/lib/server/core/webhookEngine.ts` | HMAC-SHA256 verification, 5-minute replay protection, `event_id` deduplication, async dispatch |
| Provider Engine | `src/lib/server/providers/engine.ts` | `ITelecomProvider` contract, capability discovery, circuit-breaker-wrapped adapters, `MockTelecomProvider` |
| Idempotency Guard | `src/lib/server/idempotency.ts` | Request-hash-verified `Idempotency-Key` storage for financial and provisioning writes |
| SSRF Protection | `src/lib/server/ssrf.ts` | Outbound URL validation blocking private RFC1918, loopback, link-local, and cloud metadata IPs |
| Telemetry | `src/lib/server/telemetry.ts` | Prometheus counters, latency buckets, auth/provider/payment/webhook error counters |
| Fast Cache | `src/lib/server/fastCache.ts` | Stale-while-revalidate in-memory cache (compatible with Valkey/Redis swap) |

## Internal Communication & Resilience Rules

### 1. Financial Retry Guardrail
`withRetry()` strictly enforces that **no financial operation may ever be retried without an `idempotencyKey`**:
- If `isFinancial: true` and `idempotencyKey` is empty or missing, `withRetry()` immediately throws `FinancialRetryWithoutIdempotencyError`.
- Payment and order endpoints require `Idempotency-Key` on mutation requests.

### 2. Circuit Breakers
Every outbound provider adapter call runs through `withCircuitBreaker('provider:<id>', ...)`:
- Opens after 5 consecutive failures (`failureThreshold: 5`).
- Enters `HALF_OPEN` after 30 seconds (`cooldownMs: 30_000`) to probe recovery.
- Live status is exposed to `TECHNICAL_ADMIN` / `SUPER_ADMIN` via `GET /api/v1/admin`.

### 3. Asynchronous Job Queue & RabbitMQ Path
Seven standard async topics are supported out of the box:
- `sim.activate`
- `esim.provision`
- `payment.notify`
- `provider.callback`
- `customer.notify`
- `usage.sync`
- `subscription.update`

Jobs retry with exponential backoff (`baseDelayMs * 2^(attempts-1)`) and move to `dead_letter` once `attempts >= max_attempts`.

**RabbitMQ Evaluation:**
- **Current stage (single-node / low volume):** Persistent SQLite `telebey_async_jobs` keeps operational complexity minimal with zero extra broker failure modes while preserving the exact topic + payload + idempotency key message contract.
- **Scale-out stage (>500 msg/s or multi-worker deployment):** Swap the `enqueueAsyncJob` / `processDueAsyncJobs` backing store to RabbitMQ quorum queues (`x-dead-letter-exchange: telebey.dlx`) without changing any domain endpoint or job handler signature.
