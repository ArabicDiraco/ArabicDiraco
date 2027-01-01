# Global Data & Roaming Product Discovery

Implemented in `discoverGlobalProducts()` (`src/lib/server/customer/superAppHub.ts`) and served at `GET /api/v1/customer/products`.

## 1. Supported Telecom Categories

- `country_esim`
- `regional_esim`
- `global_esim`
- `local_sim`
- `data_package`
- `voice_package`
- `sms_package`
- `business_connectivity`

## 2. Provider-Backed Availability & Localization

- Filters strictly to active sellable plans (`plan.isActive === true`) enriched with operational MNO operator names and network technologies (`4G_LTE`, `5G_NSA`, `5G_SA`) from `mvnoRegistry.ts`.
- Computes transparent localized retail pricing (currency, subtotal, VAT rate, total) through the centralized `pricingEngine.ts` so Web, iOS, and Android always display identical totals.
- **Initial Launch Markets:** Saudi Arabia (`SA`, `SAR`, VAT 15%, `mada` / Moyasar / Tap / PayTabs) and United Arab Emirates (`AE`, `AED`, VAT 5%).
- **Expansion Markets:** Netherlands (`NL`), Belgium (`BE`), European Union (`EU`), and International (`INTL`).
- **Languages:** English (`en`, LTR) and Arabic (`ar`, RTL) as initial priorities, reusing Telebey's existing i18n framework.
- **Side-by-Side Comparison:** Pass `?compare=<planId1>,<planId2>` to compare allowances, validity, coverage, and localized pricing cleanly.
