# Telecom Network Operations Center (NOC)

Implemented in `src/lib/server/telecom/nocEngine.ts` (`GET /api/v1/telecom/noc`) and `src/lib/server/telecom/aiNetworkIntel.ts` (`POST /api/v1/telecom/ai-intel`).

## NOC Architecture

```mermaid
flowchart LR
    MNO["MNO Registry\n(mvnoEngine.ts)"] --> NOC["Telecom NOC\n/api/v1/telecom/noc"]
    PROV["Provider Resilience\n(Circuits & Health)"] --> NOC
    LC["SIM & eSIM RSP\n(simLifecycle.ts)"] --> NOC
    USG["Deduplicated Usage\n(usageEngine.ts)"] --> NOC
    ROAM["Roaming Zones\n(roamingEngine.ts)"] --> NOC
    INC["Ops Incidents & Queues"] --> NOC
    NOC --> AI["AI Network Intelligence\n/api/v1/telecom/ai-intel\n(Read-Only · Masked IDs)"]
```

## Operational Capabilities
- Real-time visibility into operator status, country coverage, provider connectivity, SIM/eSIM lifecycle states, usage sync, roaming zones, failed/cancelled transactions, async queues, webhooks, and P0–P3 incidents.
- **AI Network Intelligence Guardrails:** Strictly `readOnly: true`, masks ICCIDs and EIDs, and enforces `simCredentialsModified: false`, `networkConfigModified: false`, and `financialRecordsModified: false`.
