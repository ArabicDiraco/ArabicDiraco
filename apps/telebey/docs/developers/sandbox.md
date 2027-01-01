# Isolated Developer Sandbox Environment

Implemented in `src/lib/server/developers/sandboxEngine.ts` (`GET/POST /api/v1/developers/sandbox`).

## Complete Production Isolation
- All sandbox entities live strictly in `telebey_sandbox_records` (zero reads/writes against production customers, SIMs, orders, or payment ledgers).
- **Hard Guard:** Calling `/api/v1/developers/sandbox` with a production token (`tb_tok_live_...`) is rejected with `403 SANDBOX_ONLY_PRODUCTION_BLOCKED`.

## Supported Simulators
- `create_test_customer` — synthetic verified test customer (`@telebey.test`)
- `provision_simulated_esim` — test ICCID (`8999900...`), test EID & LPA QR code (`sandbox.smdp.telebey.test`)
- `activate_simulated_sim` — instant simulated 5G activation
- `mock_payment` — simulate `succeeded`, `declined`, or `requires_3ds` (`realMoneyMoved: false`)
- `simulate_webhook` — test HMAC-SHA256 webhook event payload
- `simulate_error` — deterministic `400`, `401`, `403`, `409`, `429`, or `503` error testing
