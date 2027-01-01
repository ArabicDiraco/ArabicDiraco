# Telebey Customer Super App (iOS & Android Architecture)

Both iOS and Android Telebey Super Apps consume the exact same versioned backend APIs (`/api/v1/*`) as the website so zero telecom, pricing, or billing logic is duplicated on mobile clients.

## 1. Unified 12-Section Mobile Experience

Consumed via `GET /api/v1/customer/superapp?market=SA&lang=en|ar&platform=ios|android`:
1. `home` — Active lines, provider-confirmed data remaining, open tickets, unread alerts
2. `subscriptions` — Active/pending/expired plans, auto-renewal, plan changes (`/api/v1/subscriptions`)
3. `esim` — 10-step eSIM journey + native install trigger (`/api/v1/customer/esim-journey`)
4. `sim_cards` — Physical SIM status & ICCID management (`/api/v1/sim`)
5. `data_usage` — Authoritative usage & history (`/api/v1/usage`)
6. `voice_usage` — Activates automatically on voice-enabled MNO plans
7. `roaming` — Country roaming toggles & caps (`/api/v1/telecom/roaming`)
8. `products` — Provider-backed global catalog & comparisons (`/api/v1/customer/products`)
9. `payments` — Tokenized checkout & local methods (`/api/v1/finance/payments`)
10. `billing` — Invoices, order history, refund status (`/api/v1/billing`)
11. `support` — Tickets, AI assistant (`/api/v1/customer/ai-assistant`), human escalation
12. `account_settings` — Identity, MFA, devices (`/api/v1/devices`), notifications, loyalty

## 2. Platform-Specific Integration Guidelines

- **iOS:** Store access/refresh tokens strictly in Apple Keychain (`expo-secure-store` / Keychain Services); register APNs tokens via `POST /api/v1/devices`; launch eSIM installation via Apple's **iOS 17.4+ Universal Link** (`https://esimsetup.apple.com/esim_qrcode_provisioning?carddata=...`) without needing MNO-only `CommCenter` entitlements.
- **Android:** Store tokens in Android Keystore (`EncryptedSharedPreferences` / `expo-secure-store`); register FCM tokens via `POST /api/v1/devices`; launch eSIM installation via Android 9+ (API 28+) `EuiccManager` with the backend-provided LPA string.
- **Offline & Performance:** Cache read-only product discovery (`Cache-Control: public, max-age=30`) and last-confirmed eSIM QR/LPA instructions locally for offline airport access; never cache raw payment secrets.
