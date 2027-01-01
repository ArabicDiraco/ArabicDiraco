# GitHub FinTech & Billing Repository Evaluation (Next Level 07)

| Repository | Stack | License | Assessment & Decision for Telebey |
| --- | --- | --- | --- |
| `killbill/killbill` | Java | **Apache-2.0** | Mature permissive subscription billing engine. Not adopted today because it duplicates Telebey's working TypeScript/Stripe/usage core and adds JVM/MySQL operational overhead; viable Phase-3 enterprise option. |
| `getlago/lago` | Ruby / React | **AGPL-3.0** | Strong usage-metering design, but **AGPL-3.0** creates network-copyleft risk for B2B white-label resale. Telebey's native `usageEngine.ts` + `usageBilling.ts` delivers deduplicated usage billing cleanly in TypeScript. |
| `juspay/hyperswitch` | Rust / React | **AGPL-3.0** (core) | High-throughput payment switch, but **AGPL-3.0** core + Rust infrastructure is heavy for current scale. Adopted architectural pattern (unified multi-gateway router + PCI tokenization) directly in `paymentOrchestrator.ts`. |
| `medusajs/medusa` | Node / TS | **MIT** | Permissive headless commerce framework, but unnecessary duplication since Telebey already has full SvelteKit commerce, catalog, orders, and cart modules. |
| `frappe/erpnext` | Python / JS | **GPL-3.0** | Comprehensive accounting ERP. **Never embed GPL-3.0 code**; evaluate strictly as an isolated external accounting system fed by Telebey's sequential invoices & balanced GL journal exports. |
| `apache/fineract` | Java / Spring | **Apache-2.0** | Core banking platform for licensed banks/MFIs. Overkill for an MVNO (Telebey is not a bank and does not hold regulated deposits); adopted its double-entry accounting principles in `doubleEntryLedger.ts`. |
