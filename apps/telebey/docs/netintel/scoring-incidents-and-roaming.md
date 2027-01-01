# Provider Quality Scoring, Network Incidents, Roaming Intelligence & Global Map

## 1. Auditable Provider Quality Scoring (`GET /api/v1/netintel/scores`)

Telebey never fabricates provider scores. When zero samples exist for a provider or market, the engine returns `count: 0` / `hasMeasuredData: false`.
For observed providers, the transparent formula weights available measurements:
- Availability: `30%`
- Activation success: `25%`
- Provisioning success: `15%`
- Latency (`max(0, 100 - latencyMs / 10)`): `15%`
- Packet loss (`max(0, 100 - packetLossPct * 15)`): `10%`
- Roaming reliability: `5%`
- Minus incident penalty: `8` points per open incident + `2` points per historical incident (capped at `10`).

Every score includes `sampleCount` and `provenance` (`directlyMeasuredSamples`, `providerReportedSamples`, `estimatedSamples`).

## 2. 10-Category Network Incident Management (`GET/POST /api/v1/netintel/incidents`)

Supports `provider_outage`, `roaming_failure`, `esim_provisioning_failure`, `sim_activation_failure`, `data_degradation`, `sms_delivery_failure`, `voice_connectivity_issue`, `api_outage`, `security_incident`, and `billing_integration_issue`.
Every incident maintains an immutable investigation timeline, owner, severity (`P0`–`P3`), affected providers/countries/services, root cause, resolution, and on-demand post-incident reports (`?reportFor=<id>`) correlated with provider telemetry.

## 3. Verified Roaming Intelligence & Global Network Map (`/noc`)

- Roaming analytics reads exclusively from verified roaming agreements (`listRoamingZones()`) and stored telemetry — Telebey never infers a commercial roaming agreement solely because a radio network is technically visible.
- The Global Network Map (`/en/noc` & `/api/v1/netintel/map`) plots configured countries with filters (`country`, `provider`, `technology`, `status`, `severity`) and explicitly displays `commercialCoverageOnly: true` (never claiming guaranteed indoor RF signal strength).
- Predictive monitoring (`GET /api/v1/netintel/predictive`) strictly separates `confirmed_incident`, `detected_anomaly`, `forecast`, and `ai_recommendation`.
