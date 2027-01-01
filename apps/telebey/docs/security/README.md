# Telebey Security Architecture & Identity Governance

## 1. Seven-Role RBAC & Least-Privilege Matrix

Implemented in `src/lib/server/core/rbac.ts`:

| Role | Primary Scope | Key Permissions |
| --- | --- | --- |
| `SUPER_ADMIN` | Full platform governance | All 24 permissions including `system.configure` and `audit.read` |
| `ADMIN` | Operational administration | Customer, subscription, billing, payment, provider read, admin read/write, audit read |
| `TECHNICAL_ADMIN` | Platform & telecom engineering | Provider read/write, webhook management, queue/circuit ops, telemetry/metrics, admin read |
| `FINANCE_ADMIN` | Revenue, billing & refunds | Billing read/write, payments read/refund (human approval required in Slack), reports read |
| `CUSTOMER_SUPPORT` | Frontline support | Customer/account/subscription/SIM/eSIM read, support ticket & notification actions |
| `TELECOM_OPERATOR` | Network & SIM operations | SIM/eSIM provisioning, suspend/reactivate, provider read, usage read |
| `CUSTOMER` | Self-service subscriber | Own profile, account, subscriptions, eSIM/SIM, numbers, usage, billing, payments, notifications |

- Legacy `admin` tokens map cleanly to `ADMIN` (`SUPER_ADMIN` when explicit role claim is present), preserving backward compatibility without weakening access controls.
- Customers attempting to call `/api/v1/admin` or `/api/v1/providers` receive HTTP `403 FORBIDDEN`.

## 2. Identity Provider Evaluation: Keycloak vs AUTHENTIC

| Criterion | Existing AUTHENTIC OIDC (`auth.arabicdiraco.com`) | Self-Hosted Keycloak |
| --- | --- | --- |
| OAuth 2.0 / OIDC | Supported today across all Diraco apps | Full OAuth 2.0 / OIDC / SAML |
| MFA & Refresh Rotation | Supported centrally via Diraco IdP | Built-in WebAuthn / TOTP / rotation |
| Operational Overhead | Zero additional JVM/DB cluster | Requires dedicated JVM (1–2 GB RAM) + Postgres HA |
| Recommendation | **Keep as primary IdP** for unified Arabic Diraco SSO; map OIDC `role` claims directly into Telebey's 7-role RBAC | Adopt Keycloak only if enterprise B2B tenants require self-service SAML federation or isolated white-label realms |

## 3. OWASP API Security Top 10 Controls

1. **Broken Object Level Authorization (BOLA):** Customer endpoints scope all queries strictly to `event.locals.session.sub` / `account_id`.
2. **Broken Authentication:** HttpOnly/Secure/SameSite cookies for web, Bearer tokens for mobile, brute-force lockout & rate limiting at gateway + firewall.
3. **Mass Assignment / Input Validation:** Strict JSON body schemas enforced in `src/lib/server/shapes.ts` (unknown fields stripped before handlers execute).
4. **SSRF Protection:** All outbound provider/webhook URLs validated via `src/lib/server/ssrf.ts` (blocks RFC1918, loopback, IPv6 ULA, and `169.254.169.254`).
5. **Webhook Integrity:** `src/lib/server/core/webhookEngine.ts` enforces HMAC-SHA256 constant-time verification, 5-minute timestamp window replay guard, and `event_id` deduplication.
6. **Secrets Hygiene:** All secrets come exclusively from environment variables (`DATA_KEY`, `STRIPE_SECRET_KEY`, `SLACK_BOT_TOKEN`, `METRICS_SCRAPE_TOKEN`, provider keys). Never logged, never committed, never exposed to client bundles.
7. **Financial Safety:** Bots and automated jobs can never refund, pay, or sign contracts without human Slack approval; retries without `Idempotency-Key` are rejected in code.
