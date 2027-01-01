# International Roaming Management

Implemented in `src/lib/server/telecom/roamingEngine.ts` (`GET/POST /api/v1/telecom/roaming`).

## Wholesale vs Bilateral Roaming Honesty Rule

Direct international roaming under GSMA standards (**AA.12**, **AA.14**, **IR.21**, IPX/GRX, TAP/BCE clearing) requires a licensed MNO/Full-MVNO IMSI sponsor and signed bilateral agreements with every visited operator.

- Today, Telebey delivers roaming through **authorized wholesale eSIM roaming partners** (`agreementType: "wholesale_esim_roaming"`), never claiming unverified direct bilateral interconnections (`directBilateralAgreementClaimed: false`).
- Every roaming zone stores partner networks, wholesale provider, per-GB/voice/SMS tariffs, daily data cap, and availability status.
- Operators/admins can enforce per-subscription roaming bars, blocked countries, and daily data caps via `POST /api/v1/telecom/roaming`.
