# Autonomous Operations Permission Model

Implemented in `src/lib/server/ops/permissions.ts` and enforced on every recovery call in `selfHealing.ts` and `POST /api/v1/ops/heal`.

## Three Permission Levels

### LEVEL 1 – OBSERVE (Always Permitted)
- Read approved metrics, health probes, and secret-scrubbed logs (`telemetry.read`)
- Classify incidents and detect anomalies (`incident.analyze`)
- Compute capacity forecasts (`capacity.forecast`)
- Generate daily infrastructure health reports (`report.generate`)

### LEVEL 2 – CONTROLLED AUTOMATION (Logged & Reversible)
- Clear approved temporary read caches (`cache.clear_temp`)
- Process and retry safe non-financial async jobs (`queue.retry_safe_jobs`)
- Isolate unhealthy telecom provider behind circuit breaker (`provider.trip_circuit`)
- Probe provider health endpoint to close circuit after recovery (`provider.probe_recovery`)
- Reload policy-approved stateless workers (`service.restart_stateless`)
- Notify administrators (`alert.notify_admins`)

### LEVEL 3 – HUMAN APPROVAL REQUIRED (Strictly Blocked from Autonomous Execution)
Any autonomous attempt to execute a Level 3 action is **refused in code** (`HTTP 409 HUMAN_APPROVAL_REQUIRED`), recorded in `telebey_ops_actions`, and opens an `awaiting_approval` incident for human review:
- Database restarts or schema migrations (`database.restart`, `database.migrate`)
- Production infrastructure/IaC modifications (`infrastructure.modify_prod`)
- DNS or TLS routing modifications (`dns.modify`)
- Global firewall policy changes (`firewall.policy_change`)
- Customer data modifications (`customer.data_modify`)
- Payment system changes or refunds (`payment.config_modify`)
- Secret or encryption key rotation (`secret.rotate`)
- Telecom provider contract changes or mid-transaction provider switches (`provider.contract_change`, `provider.switch_live_transaction`)
- Any destructive operation (`system.destructive_op`)
