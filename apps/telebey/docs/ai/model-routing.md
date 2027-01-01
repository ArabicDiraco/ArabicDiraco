# Centralized AI Model Routing & Cost Governance

Telebey centralizes model selection in `src/lib/server/ai/modelRouter.ts` so individual agents never hardcode vendor API keys or bypass corporate data-protection rules.

## 1. Complexity Tiers & Fallback Chain

| Route ID | Tier | Provider | Model | Fallback | Approved for Sensitive Data |
|---|---|---|---|---|---|
| `telebey-local-deterministic` | `fast` | `telebey-internal` | `telebey-grounded-engine-v1` | None (always available) | Yes |
| `gateway-fast` | `fast` | `litellm-approved-eu-gcc` | `gemini-2.5-flash` | `telebey-local-deterministic` | Yes |
| `gateway-balanced` | `balanced` | `litellm-approved-eu-gcc` | `gemini-2.5-pro` | `gateway-fast` | Yes |
| `external-unapproved-demo` | `reasoning` | `third-party-unapproved` | `external-public-model` | `telebey-local-deterministic` | **No (Blocked)** |

## 2. Data-Protection Allowlist Enforcement

When `selectModelRoute({ tier, containsSensitiveData: true, preferredModelId })` runs:
1. Any route with `approvedForSensitiveData: false` is stripped from the candidate list before selection.
2. If an external gateway (`LITELLM_BASE_URL` or `AI_GATEWAY_URL`) is not configured in server environment variables, routing degrades gracefully to `telebey-local-deterministic` (`usedFallback: true`, `$0.00` cost, zero external egress).
3. All external provider keys live exclusively in server-side environment variables managed by LiteLLM / Vault — never in frontend bundles, Git, or agent prompts.

## 3. Token & Cost Accounting

Every routed call computes estimated USD spend via `estimateTokenCostUsd(route, inputTokens, outputTokens)` and persists it to `telebey_ai_traces` for continuous budget monitoring.
