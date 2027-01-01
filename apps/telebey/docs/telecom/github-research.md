# GitHub Telecom Core & Standards Research (Next Level 06)

| Repository | Language | License | Maintenance | Telebey Recommendation |
| --- | --- | --- | --- | --- |
| `open5gs/open5gs` | C | AGPL-3.0 (commercial via NewPlane) | Active (toward 3GPP Rel-19) | **Isolated Lab Only.** Already modeled in `telebeyStore.ts`; do not run live without telecom license & AGPL review. |
| `free5gc/free5gc` | Go | **Apache-2.0** | Active (Linux Foundation, Rel-17) | **Preferred Permissive 5G Core** if Telebey later deploys an authorized Full-MVNO core. |
| `magma/magma` | C++/Go/Python | **BSD-3-Clause** | Moderate community-driven | **Reference / FWA Option.** Slower velocity than free5GC/Open5GS. |
| `aligungr/UERANSIM` | C++ | AGPL-3.0 (dual commercial) | Active | **Recommended Dev/Staging 5G RAN/UE Simulator** for isolated lab tests only. |
| `tmforum-apis/TMF635_UsageManagement` | OpenAPI | **Apache-2.0** | Active | **Adopted via Adapter** (`/api/v1/tmf/usageManagement/v4/usage`). |
| `tmforum-apis/TMF638_ServiceInventory` | OpenAPI | **Apache-2.0** | Active | **Adopted via Adapter** (`/api/v1/tmf/serviceInventory/v4/service`). |
| `tmforum-apis/TMF640_ActivationConfiguration` & `TMF641_ServiceOrder` | OpenAPI | **Apache-2.0** | Active | **Adopted via Adapter** (`/api/v1/tmf/serviceOrdering/v4/serviceOrder`). |
| `tmforum-apis/TMF677_UsageConsumption` | OpenAPI | **Apache-2.0** | Active | **Adopted via Adapter** (`/api/v1/tmf/usageConsumption/v4/usageConsumptionReport`). |
