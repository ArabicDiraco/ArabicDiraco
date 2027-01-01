# Telebey Telecom Provider Connectivity Engine

Telebey decouples core business logic from every wholesale telecom carrier via `src/lib/server/providers/engine.ts`.

## 1. Standardized `ITelecomProvider` Interface

Every adapter implements (or wraps via `wrapSupplierAsProvider`) the following 12 operations plus health checks:

- `getProducts()` — catalogue of available plans/packages
- `getCoverage()` — country/network coverage list
- `getPricing()` — wholesale/retail rate card
- `createSubscription(input)` — create subscriber line
- `activateSim(input)` — activate physical SIM
- `provisionEsim(input)` — allocate eSIM profile + SM-DP+/LPA activation code
- `suspendService(input)` — temporary bar/suspension
- `reactivateService(input)` — lift suspension
- `terminateService(input)` — permanent deactivation
- `getUsage(input)` — data/voice/SMS consumption lookup
- `getAccountStatus(input)` — subscriber status check
- `processWebhook(input)` — provider-specific callback normalization
- `healthCheck()` — connectivity & latency probe

## 2. Capability Discovery & Validation

Not all wholesale suppliers support every operation (for example, some are eSIM-only and do not support physical SIM activation or suspend/reactivate).
- Each adapter declares an explicit `capabilities: CapabilityMap` object.
- Before executing an unsupported operation, `assertCapability()` throws `ProviderCapabilityError` (HTTP `501` / structured `PROVIDER_CAPABILITY_UNSUPPORTED`), preventing silent failures or partial writes.

## 3. Switchable Adapters

Select the active provider via `SUPPLIER` environment variable:

| `SUPPLIER` Value | Provider | Mode |
| --- | --- | --- |
| `firsty` | Firsty Sandbox / Live | Switchable wholesale eSIM |
| `miragetel` | MirageTEL | Switchable wholesale eSIM |
| `telnyx` | Telnyx | Programmable SIM/eSIM & numbers |
| `zetexa` | Zetexa | Travel eSIM inventory |
| `sudarva` | Sudarva | Regional telecom partner |
| `mock` | `MockTelecomProvider` | Deterministic local/CI testing (zero external calls, zero customer impact) |

Every adapter call is automatically protected by a per-provider circuit breaker (`provider:<id>`) and records Prometheus failure metrics (`telebey_provider_errors_total`).

## 4. Custom SPN (`TELEBEY`) Verification Gate

`GET /api/v1/providers` reports:
```json
"spn": {
  "requested": "TELEBEY",
  "verified": false,
  "requiredTests": ["du UAE (iPhone)", "du UAE (Android)", "Etisalat e& UAE (iPhone)", "Etisalat e& UAE (Android)"]
}
```
Custom SPN display (`TELEBEY`) must **never** be promised to customers until real physical/eSIM testing in Dubai passes on both **du** and **Etisalat (e&)** across iPhone and Android devices.
