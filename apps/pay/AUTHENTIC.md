# AUTHENTIC — how it works

**AUTHENTIC** (`nl.verificatie.authenticatie`, domain **authic.org**) is the companion iOS security, authenticator, login approval, and digital identity app for the **Arabic Diraco / Diro / Diraco Pay** ecosystem.

The `/authentic` showcase pages in Diraco Pay explain each part of the tool using the app's screenshots and design previews from `static/authentic/`:

| Route | Purpose | File |
|---|---|---|
| `/authentic` | Overview, 6-screen gallery and feature summary | `src/routes/authentic/+page.svelte` |
| `/authentic/how-it-works` | Passwordless sign-in, offline TOTP codes, QR scanner and architecture | `src/routes/authentic/how-it-works/+page.svelte` |
| `/authentic/approvals` | *Log in with AUTHENTIC* (`qr` and `app` channels) and PSD2 payment approvals | `src/routes/authentic/approvals/+page.svelte` |
| `/authentic/identity` | On-device ID/passport MRZ scan, EU Digital Identity Wallet and Secure Browser | `src/routes/authentic/identity/+page.svelte` |
| `/authentic/security` | Trusted Devices, token rotation, PSD2 / OWASP MASVS controls and readiness | `src/routes/authentic/security/+page.svelte` |

---

## 1. Architecture at a glance

```
iOS app (SwiftUI, iOS 17+)                          authic.org (backend)
├─ Onboarding: email → 6-digit code → Passkey       api.authic.org (ASP.NET Core 8 minimal API)
├─ Authenticator (TOTP, Keychain ThisDeviceOnly)     ├─ /v1/auth/*            email OTP, passkey, refresh, logout
├─ Approvals (Secure Enclave P-256 + Face ID) ──────►├─ /v1/login-requests/*  create, claim, approve, verify
├─ Trusted Devices & Security Log                    ├─ /v1/sessions/*        list & revoke active devices
├─ Identity (on-device MRZ parser)                   ├─ /v1/identity/*        verification state machine
├─ EU Digital Identity Wallet (EUDI Wallet Kit)      └─ PostgreSQL 16         auth, identity, hash-chained audit
└─ Secure Browser (WKWebView, gov allowlist)
```

Core separation of responsibilities:

- **TOTP secrets stay on the iPhone.** The server never sees or stores the user's two-step authenticator accounts.
- **Security state lives on the server.** Sessions, trusted devices, approval requests, verification status, and audit events come from `api.authic.org` backed by PostgreSQL 16.
- **Defence in depth.** Critical invariants (append-only hash-chained audit log, verification transitions, one active approval key per session) are enforced in both application code and PostgreSQL triggers/indexes.

---

## 2. Passwordless sign-in (Email → OTP → Passkey)

AUTHENTIC uses no passwords:

1. **Email OTP (`POST /v1/auth/email/start`, `POST /v1/auth/email/verify`):** user enters their email and receives a 6-digit code (maximum 5 attempts per code).
2. **Passkey registration (first sign-in):** if the account has no passkey yet, the app registers a WebAuthn/FIDO2 passkey bound to `authic.org` with Face ID / passcode user verification required.
3. **Passkey confirmation (every later sign-in):** verifying the email code returns `{ status: "passkey_required", ticket, options }` instead of a session. Only answering the challenge at `POST /v1/auth/passkey` issues tokens — so a compromised email inbox alone cannot sign in.
4. **Tokens:**
   - **Access token:** ES256 JWT, 10-minute lifetime (`sub`, `sid`, `jti`); every API call checks that the session has not been revoked.
   - **Refresh token:** 256-bit opaque token stored as SHA-256, 30-day lifetime, single-use rotation in a token family. Reuse detection revokes the entire session and its device approval key immediately.

---

## 3. Two-step Authenticator (TOTP)

- Scans `otpauth://totp/...` QR codes or accepts manual Base32 keys.
- Supports **SHA1, SHA256, and SHA512**, 6–8 digits, and configurable intervals (RFC 4226 / RFC 6238).
- Secrets are saved in the **iOS Keychain** with `ThisDeviceOnly` accessibility (never synced via iCloud).
- Tapping a code copies it locally and automatically clears the clipboard after **60 seconds**.
- App locks with **Face ID, Touch ID, or device passcode** (idle timeout choices: Immediately, 1 min, or 5 min max). Codes are hidden during screen recording or mirroring.

---

## 4. Log in with AUTHENTIC (Web QR & Mobile App Handoff)

Services such as `auth.diraco.com` (web) and the Diro mobile app authenticate users and authorise payments via `POST /v1/login-requests`:

| Channel | Flow | Link format |
|---|---|---|
| `qr` (Web) | Website displays QR code + 6-char match code (`K7Q-4M2`) | `https://id.authic.org/{hash}/{id}/{token}/{code}` |
| `app` (Mobile) | App opens AUTHENTIC directly and returns via registered `returnUrl` | `authentic://login/{hash}/{id}/{token}/{code}` |

How the approval works:

1. Each request lives **2 minutes** and carries a 256-bit one-time scan token (first claim wins) plus a 16-character SHA-256 integrity hash.
2. The iPhone displays the service name, device, location, IP, the 6-character match code (`K7Q-4M2`), and — for payments — the **exact amount, currency, and recipient** (`transaction`).
3. Confirming prompts **Face ID** (`.biometryCurrentSet`) and signs a canonical payload (`AUTHENTIC-APPROVAL-v1`) with the phone's **Secure Enclave ECDSA P-256** key.
4. The relying service polls `GET /v1/login-requests/{id}` and verifies the status, `client`, `transaction` details, and DER signature against `devicePublicKey` (`sdk/node` → `verifyApproval`).
5. Services receive a **pairwise `subject`** so two different services cannot correlate the same user.

### Bank-grade payment controls

- **24-hour new device cooldown:** newly added iPhones can approve logins immediately, but payment approvals return `403 device_too_new` for 24 hours (`Approvals:NewDevicePaymentDelay`, min 1 hour in production).
- **Same-phone continuity:** signing back in on the same physical phone re-binds its existing Secure Enclave key without resetting the 24-hour delay.
- **Instant key kill:** revoking a device in **Trusted Devices** or triggering refresh-token theft detection invalidates its approval key immediately.
- **Jailbreak/hooking check:** payment approvals are refused on modified iPhones.

---

## 5. Identity Verification, EU Digital Identity Wallet & Secure Browser

### Identity Verification
- Supports **Passport, UAE Emirates ID, European ID card, and Residence permit**.
- An **on-device MRZ parser** reads and validates check digits and expiry dates locally without uploading raw document photos.
- The backend enforces the case state machine (`pending` → `manual_review` → `verified` | `rejected`) via database triggers. Live camera capture, NFC chip passive auth, active liveness, and face match are pending a certified KYC vendor integration.

### EU Digital Identity Wallet
- Built on **EUDI Wallet Kit 1.3.2** (Apache-2.0) with keys in the Secure Enclave and documents in Keychain (`org.authic.eudi`).
- Supports **OpenID4VCI** credential issuance (PID, mDL) and **OpenID4VP** selective-disclosure sharing with Face ID confirmation and EU trusted-list verification (`readerTrustPolicy: .enforce`).
- Currently pointed at the EU reference test servers (`issuer.eudiw.dev`, `wallet-provider.eudiw.dev`) with a test-environment banner.

### Secure Browser (Government Sign-in Only)
- Ephemeral `WKWebsiteDataStore` wiped on close (zero history, cache, or cookies saved).
- Enforces a strict HTTPS allowlist (`digid.nl`, `overheid.nl`, `belastingdienst.nl`, `uwv.nl`, `duo.nl`, `svb.nl`, `rijksoverheid.nl`, `eherkenning.nl`, `europa.eu`) across both navigations and WebKit content rules (blocking third-party scripts, trackers, cookies, downloads, extensions, and popups; failing closed if rules fail to compile).

---

## 6. Current scope & pre-production checklist

While the backend API, SDKs, previews, and SwiftUI sources are built, the following owner and compliance steps are required before production launch on `authic.org`:

1. Compile and test the iOS app in Xcode 26+ on macOS with a paid **Apple Developer** team (Associated Domains for `authic.org` / `id.authic.org`, App Attest, push notifications).
2. Provision production hosting for `api.authic.org` and `id.authic.org` with TLS, HSM/KMS key management, WAF, SIEM logging, SMTP, and certificate pinning.
3. Integrate a certified **KYC / liveness** vendor and production **EUDI LoTE** trust anchors + Wallet Attestation.
4. Complete an independent penetration test (OWASP MASTG + API), DPIA, and DORA ICT risk review.
