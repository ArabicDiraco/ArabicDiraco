# Centralized Incident Management

Implemented in `src/lib/server/ops/incidentEngine.ts` (`GET/POST /api/v1/ops/incidents`) and daily reporting (`GET /api/v1/ops?report=daily`).

## Severity Classification

| Severity | Definition | Response Target | Notification |
| --- | --- | --- | --- |
| **P0 – Critical** | Full outage, DB saturation/corruption, failed encrypted backup, tamper detected | Immediate (< 5 min) | Slack `#incidents` + `#executive-management` + Admin |
| **P1 – High** | Telecom provider outage, payment failure burst, high 5xx rate, security spike | < 15 min | Slack `#incidents` / `#network-incidents` / `#finance` |
| **P2 – Medium** | Elevated latency, dead-letter queue items, single non-critical degradation | < 2 hours | Admin Dashboard + Daily Health Report |
| **P3 – Low** | Routine self-healed events (temporary cache refresh, recovered probe) | Next business day | Logged in incident history |

## Standard Incident Record Schema
Every incident persisted in `telebey_ops_incidents` contains:
- `id` (`INC-YYYYMMDD-XXXXXX`), `timestamp`, `affectedComponent`, `severity`
- `title`, `errorDescription`, `rootCauseAnalysis`, `impactAssessment`, `recommendedAction`
- `recoveryStatus` (`open` | `investigating` | `mitigated` | `awaiting_approval` | `resolved`)
- `resolutionHistory` (immutable chronological audit trail of actors, status transitions, and notes)
