# eSIM Remote SIM Provisioning (GSMA RSP)

Implemented in `src/lib/server/telecom/simLifecycle.ts` alongside `src/lib/server/providers/engine.ts`.

## GSMA SGP.22 / SGP.32 Compliance Policy

Production consumer (iOS/Android — GSMA **SGP.22**) and IoT (GSMA **SGP.32**) eUICCs cryptographically reject any SM-DP+ server whose certificate is not chained to a **GSMA Certificate Issuer (CI)**, which requires **GSMA SAS-SM** security accreditation.

Accordingly, Telebey enforces:
1. **No Uncertified Local SM-DP+:** `provisionSimLifecycle()` rejects any unknown/uncertified provider ID. All eSIM profiles are provisioned exclusively through authorized GSMA SAS-SM certified wholesale partners (`firsty`, `miragetel`, `telnyx`, `zetexa`, `sudarva`, or `mock` in test mode).
2. **Strict EID Validation:** Optional eUICC Identifiers (`EID`) are validated against the GSMA 32-character hexadecimal specification.
3. **Full RSP State Tracking:** `profile_created` → `released` → `downloaded` → `installed` → `enabled` → `disabled` → `deleted`.
4. **Custom SPN (`TELEBEY`) Gate:** Remains `verified: false` until physical eSIM testing in Dubai succeeds on **du** and **Etisalat (e&)** across iPhone and Android.
