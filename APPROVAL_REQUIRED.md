# Founder approval required

Nothing below has been done. Each item needs the founder's explicit approval first. No API, script, service or
account may be used to get around these gates.

## Hard gates (from the mission brief)

| Gate | Status | What is in place instead |
|---|---|---|
| Deploying to production | Not done | Code only. `Banking:Mode` accepts only `sandbox`; the API refuses to start otherwise. |
| Enabling real financial transactions | Not done | All balances are simulated. Money enters only through **sandbox funding**, which exists only in sandbox mode. |
| Connecting real customer funds | Not done | No partner bank, safeguarding or settlement account is connected. |
| Initiating real transfers | Not done | External payments go to `SandboxPaymentRailProvider`, which only records them. |
| Issuing real payment cards | Not done | `SandboxCardIssuingProvider` makes up a token and last four digits. No card number exists anywhere. |
| Signing external contracts | Not done | Provider interfaces are ready for: a licensed partner bank/EMI, a card issuer-processor (PCI DSS), KYC/KYB, screening, FX. |
| Purchasing software or services | Not done | Only open-source tools already in the repo were used. |
| Creating paid cloud resources | Not done | PostgreSQL ran locally for tests only. |
| Registering or submitting regulatory applications | Not done | Research in `docs/banking/REGULATORY.md`; nothing was filed. |
| Sending real customer communications | Not done | Notifications are in-app records only; no email or SMS is sent by banking. |
| Deleting production data | Not done | No production data exists. |
| Changing production infrastructure | Not done | — |
| Publishing applications to app stores | Not done | No native app was built. |

## Decisions waiting for the founder

1. **Licensing route** (see `docs/banking/REGULATORY.md`): partner with a licensed UAE bank (banking-as-a-service),
   apply for a CBUAE Stored Value Facility or Retail Payment Services licence, or operate in a financial free zone
   (DIFC/ADGM) under that regulator. This decides the first production adapters.
2. **Partners to approach** for: sponsor/partner bank, card issuer-processor, KYC/KYB vendor, sanctions/PEP screening
   vendor, FX liquidity. Each needs a contract and a data-processing agreement.
3. **Strong customer authentication**: MFA/step-up and device binding touch the protected auth repository.
4. **Insurance content in PR #3** (from the earlier identity work): keep it out, or keep it as a separately licensed
   product? This question is still open.
5. **Compliance policy values**: high-risk countries list, monitoring thresholds, risk-scoring weights and fee
   schedule are configuration defaults written by engineering, not a compliance policy. A compliance officer must set them.
