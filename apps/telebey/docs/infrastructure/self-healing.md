# Self-Healing Infrastructure & Recovery Runbooks

Implemented in `src/lib/server/ops/selfHealing.ts`. Every recovery action is evaluated against `permissions.ts`, persisted in `telebey_ops_actions`, and linked to an operational incident.

## Controlled Recovery Playbooks

| Failure Condition | Detection Signal | Automated Response | Permission Level |
| --- | --- | --- | --- |
| Elevated API latency / stale cache | `httpAvgLatencyMs >= 800` or 5xx burst | Clear temporary read cache (`cache.clear_temp`), verify recovery | `LEVEL_2_CONTROLLED` |
| Failed / due background jobs | `telebey_async_jobs` pending / DLQ | Run safe non-financial queue sweep (`queue.retry_safe_jobs`); move exhausted jobs to DLQ | `LEVEL_2_CONTROLLED` |
| Telecom provider outage | `providerErrors >= 3` or open circuit | Trip circuit breaker (`provider.trip_circuit`), queue eligible ops, probe health (`provider.probe_recovery`) | `LEVEL_2_CONTROLLED` |
| Database lock / pool saturation | `SQLITE_BUSY` / connection pool error | Collect diagnostics, open **P0** incident, **block** autonomous DB restart, request human approval | `LEVEL_3_HUMAN_APPROVAL` |
| Disk capacity pressure (`>= 85%`) | `statfsSync` disk check | Verify off-host backup sync, open **P0/P1** incident, request human approval for resize/cleanup | `LEVEL_3_HUMAN_APPROVAL` |
| Security / webhook burst | `authFailures >= 25` or `webhookFailures >= 10` | Alert SecOps, **never** auto-block customers on unverified AI prediction, request approval for firewall changes | `LEVEL_3_HUMAN_APPROVAL` |

## Staging Fault Simulation Runbook

Simulate outages strictly in isolated staging/local environments (`POST /api/v1/ops/heal` with `mode: "simulate"`):
- Supported scenarios: `api_latency_spike`, `provider_outage`, `database_saturation`, `disk_pressure`, `webhook_failure_burst`.
- Production hosts reject simulation requests with HTTP `403 SIMULATION_DISABLED_IN_PRODUCTION`.
