# Banking security

Builds on the platform's security model (`docs/security.md`).

## Controls in place

- **Authentication**: platform JWT; every banking endpoint requires it.
- **Authorisation**: customers by membership and member role (owner, admin, approver, initiator, viewer); staff by the
  platform permission engine on five `banking.*` resources. Customers can't see each other's data (404, not 403).
- **Four eyes**: business payments above a threshold need a second authorised user; reversals need an approved request
  from a different person; case decisions can't be made by a member of the customer or by an AI actor.
- **Money integrity**: decimal-only arithmetic in minor units; balanced transactions; append-only postings with
  database guards; row locks and concurrency tokens; idempotency keys on payments, card authorisations and funding.
- **Card data**: no card number or CVV is ever received or stored; a provider token and last four digits only.
- **Audit**: every change and every staff view of a customer file is written to the hash-chained audit log.
- **Events**: payloads carry ids and amounts, never names, emails or documents.
- **Input**: length limits, control characters refused, IBAN mod-97, BIC shape, Luhn account numbers, ISO currencies.
- **CSV statements**: cells that look like formulas are prefixed so spreadsheets don't run them.
- **Secrets**: none in code; provider credentials will come from environment variables or a secret store.
- **Rate limiting**: the platform's `cms` policy on all banking endpoints.

## Not in place yet (see `KNOWN_LIMITATIONS.md`)

Strong customer authentication (MFA, step-up for payments, device binding), session risk signals, field-level
encryption of personal data, data retention and erasure workflows, signed webhooks from rail and card providers
(Hyperswitch webhooks are signed and checked since 12 Dec 2026), penetration test,
PCI DSS scoping (out of scope while no card data is handled), key management, backups and restore drills.
