# Telecom Provider Orchestration & Failover Resilience

Built across `src/lib/server/providers/engine.ts`, `src/lib/server/ops/providerResilience.ts`, and `src/lib/server/global/providerOrchestrator.ts`.

## Orchestration & Failover Guarantees
1. **Independent Provider Health & Circuits:** Each provider (`firsty`, `miragetel`, `telnyx`, `zetexa`, `sudarva`, `mock`) has its own health score, latency telemetry, and circuit breaker (`CLOSED` / `OPEN` / `HALF_OPEN`).
2. **Hard Capability Compatibility Gate:** Incompatible carriers are disqualified automatically before scoring (e.g., eSIM-only providers are never selected for `local_number` or `voice` products).
3. **Zero Silent Mid-Transaction Migration:** Active customer transactions are locked (`lockedToActiveTransaction: true`) and never silently migrated across operators without contract, compatibility, and transaction-state reconciliation (`evaluateProviderFailover()` + `LEVEL_3_HUMAN_APPROVAL`).
