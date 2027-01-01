# Global MVNO Management Engine

Implemented in `src/lib/server/telecom/mvnoEngine.ts` and exposed at `GET/POST /api/v1/telecom/mvno`.

## Multi-MNO Registry & Technology Capabilities

Every operator entry in `telebey_mno_operators` independently tracks:
- `countryCode`, `operatorName`, `mccMnc` (e.g. `420-01` STC, `420-03` Mobily, `420-04` Zain KSA, `424-03` du, `424-02` Etisalat/e&, `204-08` KPN, `206-01` Proximus)
- `wholesaleProvider` (`firsty`, `miragetel`, `telnyx`, `zetexa`, `sudarva`)
- `integrationModel` (`wholesale_esim_provider` | `mvne_aggregator` | `direct_mno_pending`)
- Explicit supported technologies (`2G`, `3G`, `4G_LTE`, `5G_NSA`, `5G_SA`) — never assumed uniformly across operators
- Feature flags: `supportsEsimRsp`, `supportsPhysicalSim`, `supportsVoice`, `supportsSms`, `smdpCertifiedPartner`

## Governance Rules
- `mvnoCoreGovernanceStatus()` explicitly reports `architectureMode: "light_mvno_wholesale_orchestrator"` and `ownMobileCoreLive: false`.
- New countries and operators are configured dynamically via `POST /api/v1/telecom/mvno` without hardcoding country logic in application code.
