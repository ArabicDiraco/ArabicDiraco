# Diraco Pay backend

The complete Arabic Diraco / DIRACO API (.NET 9, ASP.NET Core, EF Core, PostgreSQL), brought into Diraco Pay so
the payment site and its backend live and change together. It contains every module of the platform (news and
CMS, identity, products, enterprise ledger, governance, events, technology registry, corporate structure,
brokerage simulation, banking sandbox, payments) plus the **Diraco Pay** module the site uses.

Source: the ArabicDiraco monorepo (`src/`, `tests/`, `docs/`, `loadtests/`, `tools/`) as of 11 Dec 2026, with
the two newest branches merged together: `claude/intelligent-archimedes-ciivnu` (corporate structure, brokerage)
and `claude/diraco-identity-correction-96482o` (banking core). The website screenshots in `docs/screenshots`
were left out.

## Diraco Pay module

| | |
|---|---|
| Endpoints | `POST /api/v1/diraco-pay/receipts`, `GET /api/v1/diraco-pay/receipts/{number}?centralUserId=`, `GET /api/v1/diraco-pay/receipts?centralUserId=` |
| Code | `src/ArabicDiraco.Api/Controllers/v1/DiracoPayController.cs`, entity `src/ArabicDiraco.Domain/Entities/DiracoPayEntities.cs` |
| Table | `DiracoPayReceipts` (migration `20261211_13_diraco_pay` in `CmsMigrator.cs`), amounts in minor units |
| Access | Server to server only: header `X-Diraco-Pay-Key` must equal `DiracoPay:ServiceKey` (env `DiracoPay__ServiceKey`, 32+ characters). Without a key configured the endpoints answer 503 |
| Payer | The central DIRACO user id (auth.diraco.com) the site passes on; a receipt with an owner is only returned for that owner |
| Retries | The site sends one idempotency key per confirmation; the same key returns the same receipt |
| Tests | `tests/ArabicDiraco.IntegrationTests/DiracoPayIntegrationTests.cs` |

**Test mode:** no payment provider is connected. Every receipt has status `test` and no money moves. To take
real payments, the confirmation must go to a provider's hosted checkout and the receipt becomes `paid` from the
provider's webhook (`POST /api/v1/webhooks/{provider}` already exists for the platform's own payments).

## Run

```bash
cd backend
docker compose up --build            # Postgres + API on http://localhost:5000
```

Or without Docker (needs the .NET 9 SDK and a PostgreSQL database), from `backend/`:

```bash
export ConnectionStrings__DefaultConnection="Host=localhost;Port=5432;Database=diraco_pay;Username=...;Password=..."
export ConnectionStrings__Redis=none Jwt__Secret=<32+ random characters> DiracoPay__ServiceKey=<32+ random characters>
dotnet run --project src/ArabicDiraco.Api          # see launchSettings.json for the port
dotnet test ArabicDiraco.slnx                      # unit and integration tests (in-memory database)
```

All settings are in `.env.example`. Never commit real keys; they come from environment variables.
