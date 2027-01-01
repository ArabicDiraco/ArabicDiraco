# Unified Telebey Customer Identity

Telebey maintains a single canonical customer identity across the Website, iOS application, Android application, Customer Support, Billing, Subscriptions, SIM, and eSIM services.

## 1. Existing Identity Preserved (Zero Duplicate Accounts)

- Authentication reuses Telebey's AUTHENTIC session & token engine (`src/lib/server/authenticAuth.ts`, `src/lib/server/authenticSession.ts`, `/login`, `/authentic/*`, `/api/v1/auth`, `/api/v1/me`, `/api/v1/devices`).
- One `user.id` + verified `email` links all web sessions, registered iOS (APNs) and Android (FCM) mobile devices, subscriptions, orders, invoices, wallet statements, support tickets, notification preferences, and loyalty accounts.

## 2. Supported Security & Account Capabilities

- Registration, login, email verification (`user.sure` / `/profile#email`), phone verification, password recovery, and MFA.
- Session & device management across Web (`listDevices`) and iOS/Android (`GET/POST/DELETE /api/v1/devices`).
- `GET /api/v1/customer/superapp` returns the `unifiedIdentity` block summarizing verification status, active web sessions, and registered mobile devices without leaking raw push tokens or session secrets.
