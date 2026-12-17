# Banking deployment

**Not deployed anywhere.** Deploying needs the founder's approval (`APPROVAL_REQUIRED.md`).

The module ships inside the existing API image (`Dockerfile`, `docker-compose.yml`). Its tables and guards are created
by the platform migrator at start-up (`20261211_11_banking_core`).

Configuration (`appsettings` or environment, section `Banking`):

| Key | Default | Meaning |
|---|---|---|
| `Banking:Mode` | `sandbox` | Only value accepted. Anything else stops the API at start-up. |
| `Banking:Currencies` | AED, EUR, USD, GBP | Account currencies |
| `Banking:ReportingCurrency` | AED | Base for thresholds |
| `Banking:LargeTransferThreshold` | 50000 | Monitoring alert at or above (reporting currency) |
| `Banking:VelocityPerHour` | 5 | Alert above this many outgoing transfers per hour |
| `Banking:NewBeneficiaryThreshold` | 10000 | Alert for large payments to beneficiaries added < 24 h ago |
| `Banking:HighRiskCountries` | empty | Set by compliance |
| `Banking:FxSpreadBasisPoints` | 50 | Customer FX spread |
| `Banking:FxQuoteSeconds` | 30 | Quote lifetime |
| `Banking:ExternalTransferFees` | AED 10, EUR 2.5, USD 3, GBP 2.5 | Per currency |
| `Banking:SandboxFundingLimit` | 1000000 | Most one sandbox funding may add |

Production prerequisites (none met): licensed partner and contracts; production adapters; separate production
database, keys and secrets; encrypted backups with tested restores; monitoring and alerting; incident response;
penetration test; regulator sign-off where required. Test and production must never share a database, keys or
provider accounts.
