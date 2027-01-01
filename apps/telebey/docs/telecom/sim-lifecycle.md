# Physical SIM Lifecycle Management

Implemented across `src/lib/server/telebeyStore.ts`, `src/lib/server/simFlow.ts`, and `src/lib/server/telecom/simLifecycle.ts` (`GET/POST /api/v1/telecom/lifecycle`).

## State Machine

```mermaid
stateDiagram-v2
    [*] --> allocated: Provision ICCID (18-22 digits)
    allocated --> active: activate
    active --> suspended: suspend
    suspended --> active: reactivate
    active --> replaced: replace (SIM Swap -> new ICCID)
    suspended --> replaced: replace
    active --> terminated: terminate
    suspended --> terminated: terminate
    replaced --> [*]
    terminated --> [*]
```

## Security & Audit Rules
- Every state transition appends an immutable entry (`at`, `actor`, `from`, `to`, `action`, `note`) and publishes a deduplicated event to `realtimeBus.ts`.
- SIM replacement (`action: "replace"`) records `replacedByIccid` while preserving subscriber and billing continuity.
- Raw authentication keys (`K` / `OPc`) are never returned by lifecycle, partner, or AI APIs.
- Terminated SIMs cannot be transitioned back to active.
