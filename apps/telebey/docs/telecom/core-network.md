# 4G/5G Core Network Feasibility & Architecture Evaluation

> **Executive Decision:** For initial commercial operations (Saudi Arabia, UAE, Netherlands, Belgium, EU), Telebey operates as a **Light MVNO / Wholesale Orchestrator** integrated with licensed wholesale MNO/eSIM providers. Running software like Open5GS or free5GC does **not** grant telecom licensing, spectrum, interconnection, or roaming rights.

## Open-Source 4G/5G Core Comparison

| Project | Language | License | 3GPP Focus | Assessment for Telebey |
| --- | --- | --- | --- | --- |
| **free5GC** (`free5gc/free5gc`) | Go | **Apache-2.0** | 5G SA (Rel-17, SCP/BSF) | **Best permissive candidate** for an isolated Full-MVNO R&D lab when/if commercial authorization is obtained. |
| **Open5GS** (`open5gs/open5gs`) | C | **AGPL-3.0** (commercial option via NewPlane) | 4G EPC + 5G SA (toward Rel-19) | Already modeled in `telebeyStore.ts` (`Open5gsSubscriber`). Keep strictly isolated in dev/lab container—never embed AGPL code. |
| **Magma** (`magma/magma`) | C++/Go/Python | **BSD-3-Clause** | Converged 4G/5G AGW | Community-driven pace; suited for private/rural FWA rather than global travel MVNO. |
| **UERANSIM** (`aligungr/UERANSIM`) | C++ | **AGPL-3.0** (dual commercial) | 5G UE + gNodeB simulator | Ideal isolated dev/staging lab simulator paired with free5GC/Open5GS (zero production use). |

## Mandatory Prerequisites Before Any Live Own-Core Deployment
1. National MVNO / telecom operator license (e.g., CST KSA, TDRA UAE, ACM NL, BIPT BE).
2. Signed Host MNO wholesale access & radio-access interconnection agreement (S1/N2/N3/GTP-U/Diameter/HTTP2).
3. Authorized IMSI range (ITU-T E.212 MNC) & MSISDN numbering allocation.
4. Accredited SIM/eUICC key ceremony & HSM storage for `K`/`OPc` credentials.
5. Lawful interception, emergency calling (911/112/999), and national telecom security compliance.
