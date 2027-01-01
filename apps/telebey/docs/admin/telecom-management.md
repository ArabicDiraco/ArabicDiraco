# Global Telecom Management in Super Admin

Surfaces Next Level 06's Telecom Core & NOC inside Super Admin (`overview.telecomCenter` + `/api/v1/telecom/*` + `/api/v1/providers/*`):
- Multi-MNO operator registry (9 seeded operators across SA, AE, NL, BE with `2G`/`3G`/`4G_LTE`/`5G_NSA`/`5G_SA` flags).
- Switchable wholesale carrier health checks, circuit breaker states, and manual diagnostic probes (`?probe=1`).
- Physical SIM swap & GSMA eSIM RSP lifecycle management (`smdpCertifiedPartner: true`), deduplicated usage events, and international roaming controls.
- **Secrets Protection:** `secretsExposed: false` — carrier API keys, webhook secrets, and SIM K/OPc keys are never rendered in Super Admin responses.
