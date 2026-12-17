# Crypto withdrawal security (sandbox)

Crypto leaves a customer's account only through a **checked withdrawal**. The rules are enforced by the backend;
the apps only show them. A plain `type: crypto` transfer is refused with `WITHDRAWAL_REQUIRED`.

All waiting times come from the server's clock (`BankSecurityClock`), never from the request.

## The flow

1. **Security code app** (TOTP, RFC 6238): `POST …/security/mfa` gives the secret; `POST …/security/mfa/confirm`.
   The secret is stored encrypted (AES-256-GCM, `IDiroSecretBox`). There is no "switch off".
2. **Whitelist an address**: `POST …/security/addresses` with `network` and `address`.
   - Status `pending`. The address is checked for its network. Duplicates are refused, and so are your own receive addresses.
   - An address on the policy's block list becomes `blocked`, and a critical alert opens.
   - `POST …/addresses/{id}/verify` with the code moves it to `security_hold`.
   - After `AddressHoldMinutes` (60 by default, never less), the address becomes `active`.
   - Removing an address (`DELETE`) needs no code. A changed address is a new address.
3. **Withdraw**: `POST …/security/withdrawals` with `accountId`, `addressId`, `amount`, `idempotencyKey` and `onCall`. The app sends its device id in `X-Diraco-Device`.
   - It is refused when the account is locked, a hold is running, the code app isn't set up, the address isn't active, the network is wrong, the balance is short, or the amount is over the limits.
   - The first send to an address asks the **questionnaire** (`…/withdrawals/{id}/questionnaire`): 7 questions, plus follow-ups for investments, business payments and exchanges.
4. **Confirm** (`…/withdrawals/{id}/confirm`): the code plus the destination typed again.
   - Then the **risk score** (0–100) decides:

     | Level | Score | What happens |
     |---|---|---|
     | low | 0–24 | approved; booked and sent |
     | medium | 25–49 | the customer sees the reasons and must send `acceptRisk: true` |
     | high | 50–74 | `risk_review`: the security team checks it; the customer can cancel |
     | critical | 75–100 | `rejected`, critical alert |

   - Low and medium sends wait as `security_hold` while a customer hold runs.
   - When the hold ends, the send is **scored again**. If it became high or critical meanwhile, it goes to review: the clock alone never releases it.
5. States: `created → questionnaire_pending → verification_pending → (security_hold | risk_review) → approved → broadcast → confirmed`, or `rejected` / `cancelled`.
   - The customer can cancel until the send is on the network.

## Codes

- A code works once: a 30-second step is never accepted twice.
- Each challenge is for one purpose and one subject, expires after `ChallengeMinutes` (5) and allows 5 tries.
- Wrong codes are counted even though the request fails: 3 or more in 24 hours raise the risk score.

## Account takeover protection

- **Lock** (`…/security/lock`): any member, no code needed, immediate.
- **Unlock** needs the owner's or an admin's code, then waits `UnlockDelayHours` (24).
- **Identity events** (`POST /api/v1/banking/security/identity-events`):
  - the sign-in service reports password, recovery, email and phone changes and new-device sign-ins;
  - each event is signed with `Banking:IdentityEventsSecret` (`Diro-Signature: t=…,v1=…`, HMAC-SHA256, 5 minutes' tolerance);
  - each event id is accepted once;
  - a password or recovery change holds sends for `CredentialChangeHoldHours` (24); an email or phone change for `ContactChangeHoldHours` (24).
- New devices are recorded (the id is stored as a SHA-256 hash) and the customer is told. `NewDeviceHoldHours` can add a hold.

## Security team (`/api/v1/banking/ops/security`, resource `banking.security`)

| Role | Permission | Can |
|---|---|---|
| Security analyst | read | queue, withdrawal details, policy |
| Fraud investigator | update | alerts, investigations, suspend an address |
| Compliance officer | publish | reject, block or reinstate an address, ask to release |
| Security administrator | manage | change the policy (versioned and audited) |

- Releasing a withdrawal from review is the approval operation `banking.security.release`: **a second person must approve**.
- A customer's own lock or hold still wins.
- Nobody on the team can see a customer's keys: the server knows only addresses and amounts.

## Records

The tables are:

- `BankSecurityPolicies`, `BankSecurityProfiles`, `BankRegisteredDevices`;
- `BankWithdrawalAddresses`, `BankWithdrawalAddressApprovals`;
- `BankSecurityHolds`, `BankRecipientQuestionnaires`, `BankCryptoWithdrawals`;
- `BankTransactionRiskAssessments`, `BankFraudAlerts`, `BankSecurityEvents`, `BankAdminInvestigations`;
- `BankWithdrawalLimits`, `BankAuthenticationChallenges`.

The address history, questionnaires, risk assessments and security events are **append-only** (PostgreSQL triggers: no UPDATE, DELETE or TRUNCATE).

## Worker

`BankSecurityWorker` applies the clock every 30 seconds: addresses become active, holds end, unlocks happen and held sends are scored again. Reads do the same for the customer reading. Switch it off with `Banking:SecurityWorker=false`.

## Not yet

- The web dashboard's old crypto send tab gets `WITHDRAWAL_REQUIRED`: it needs the new flow (the iOS app gets it first).
- Real chains, co-signing (2-of-3) and real screening providers come later. Everything here is sandbox.
