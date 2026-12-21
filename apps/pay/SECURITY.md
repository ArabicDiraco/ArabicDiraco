# Diraco Pay: security

What is in place today, and what is not. Diraco Pay runs in a **sandbox**: no real money, card data or crypto is handled. Nothing here is a certification. No independent security assessment or penetration test has been done yet.

To report a vulnerability, contact the DIRACO security team privately. Don't open a public issue.

## In place

**Site and sessions**
- Sign-in at auth.diraco.com (authorization code with PKCE). The session is an encrypted HttpOnly cookie. The browser never holds tokens or keys.
- The Pay site calls the API only from its server, with the service key (`X-Diraco-Pay-Key`, at least 32 characters, server-side only) and a short-lived banking token per payer.
- No card number is ever asked for on any page.

**API and banking**
- Every banking endpoint needs authentication. Customers see only their own data: someone else's returns 404, not 403. Staff actions go through the platform permission engine on the `banking.*` resources.
- Business roles: owner, admin, approver, initiator, viewer.
  - A second person approves payments above a threshold the business sets.
  - Refunds need an owner, admin or approver.
- **Money integrity:**
  - integer minor units only, and balanced double-entry transactions;
  - postings that can only be added, never changed (database guards check sequence, running balance, currency and zero sum at commit);
  - row locks and concurrency tokens;
  - idempotency keys on every payment, transfer, card authorisation, refund and funding.
- Every change, and every staff view of a customer file, goes to the hash-chained audit log. Event payloads carry ids and amounts, not names or emails.
- Rate limiting, input limits, and checks on IBAN, BIC, account numbers and crypto address formats.

**Integrations**
- **Hyperswitch webhooks:**
  - The signature is checked: hex HMAC-SHA512 of the raw body with the profile's hash key, compared in constant time. An unsigned or wrongly signed request gets 401.
  - Each event id is kept once, so a replay changes nothing.
  - A webhook never moves money; it only updates the status of a sale DIRACO already booked.
  - The endpoint answers 404 when Hyperswitch isn't switched on, and the request size is limited (256 KB).
- **No double charges:** the payment and refund ids sent to Hyperswitch come from DIRACO's own keys, so retries find the existing payment.
- **Sandbox guard:** while banking is a sandbox, the API refuses to start with a Hyperswitch key that isn't a sandbox key (`snd_` or `dev_`). The test card is only ever sent under such a key.
- **Formance:** DIRACO only writes copies to it; a failure there never blocks or changes a payment. The comparison shows any difference between the two ledgers to operations.
- **Secrets:**
  - Hyperswitch API key, webhook key, Formance token, service key and database password come from environment variables or a secret store.
  - None of them is in the repository; `.env` files are ignored.

## Required before any live use

1. **Network:**
   - Hyperswitch (router, control centre), Superposition, Redis, Formance and the databases run on a private network only.
   - Formance v2 has **no built-in authentication**: never expose it. If it is reached across hosts, put it behind an authenticating proxy (`Banking:Formance:Token`). Also set `--audit-handled-header-secret`, as its startup log warns.
   - Only the API's webhook path is reachable by Hyperswitch.
2. **Card data:**
   - Live card payments must use Hyperswitch's hosted card form (its SDK), so card numbers go straight from the payer to the payment switch and never to DIRACO's servers.
   - Then confirm the PCI DSS scope with a Qualified Security Assessor. Self-hosting Hyperswitch puts the switch itself in DIRACO's PCI scope.
3. **Strong customer authentication:** multi-factor authentication, step-up for payments and refunds, and device binding. This touches the protected auth repository and needs the owner's decision.
4. **Key management:**
   - Rotation of the service key, the Hyperswitch API and hash keys, and the JWT and session secrets.
   - Hyperswitch's `master_enc_key` and its locker keys in a key management service.
5. **Field-level encryption** of personal data, plus retention and erasure workflows.
6. **Backups and restore drills** for PostgreSQL (DIRACO and Formance) and the Hyperswitch database.
7. **Monitoring:** alerts on failed or unmatched provider events, ledger-mirror mismatches and reconciliation issues.
8. **An independent penetration test and a code review of the integrations.**

More: [`backend/docs/banking/SECURITY.md`](backend/docs/banking/SECURITY.md), [`backend/docs/security.md`](backend/docs/security.md).
