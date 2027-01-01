# Automated Security Operations (SecOps)

Implemented in `src/lib/server/ops/secOps.ts` (`GET /api/v1/ops/security`), building on `securityLog.ts`, `incidents.ts`, `watch.ts`, and `firewall.ts`.

## Continuous Security Controls

1. **Tamper-Evident Security Log Chain:** Every security event in `telebey_security_events` is HMAC-chained to the previous row. Daily verification (`lookAtLog()`) detects deleted, modified, or inserted rows immediately (`log.broken`).
2. **Runtime Build Integrity / Drift Detection:** `watch.ts` hashes all compiled server files on startup and checks hourly for unexpected modifications (`site.changed`).
3. **Suspicious Login & API Abuse Detection:** Tracks failed admin/member logins, session copy/move anomalies, rate-limit floods, and invalid webhook signatures.
4. **Customer Traffic Protection Rule:** Telebey **never** automatically blocks legitimate customer traffic based solely on an unverified AI prediction. Global firewall rule changes require `LEVEL_3_HUMAN_APPROVAL`.

## Open-Source SecOps Toolchain Evaluation

| Tool | Decision | Role |
| --- | --- | --- |
| **Trivy** | Adopted in CI (`infra/ci/telebey-ci.yml`) | Blocks `CRITICAL`/`HIGH` CVEs in Docker images before staging/production |
| **CrowdSec** | Recommended at Edge | Collaborative IP threat intelligence behind Kong/Traefik with human policy review |
| **OWASP ZAP** | Staging DAST | Automated baseline vulnerability scan against staging URL before release |
| **Wazuh** | Phase 2 (Multi-node AWS) | Host intrusion detection, FIM, and centralized SIEM |
| **Falco** | Deferred | Adopt only if Kubernetes is introduced at scale |
