# Telebey Global Financial Architecture

Telebey's financial ecosystem evolves directly on top of the existing `apps/telebey` backend (`payments.ts`, `orders`, `pricingEngine.ts`, `resellerHierarchy.ts`, `usageEngine.ts`) without duplicating databases or breaking existing Stripe checkout flows.

```mermaid
flowchart TB
    subgraph Channels["Channels"]
        Web["Website · iOS · Android"]
        B2B["Resellers & Distributors"]
        Usage["Telecom Usage Engine (CDR)"]
    end

    subgraph Orchestration["Financial Core (src/lib/server/finance/)"]
        Pay["paymentOrchestrator.ts\n8 Gateways · PCI SAQ-A · Velocity Guard"]
        FX["multiCurrency.ts\nAED · SAR · EUR · USD · GBP"]
        Wallet["customerWallet.ts\nClosed-Loop Prepaid Balance"]
        UB["usageBilling.ts\nDeduplicated CDR Rating"]
        Inv["invoicingAndRecon.ts\nSequential INV/CN · Reconciliation"]
        Ledger["doubleEntryLedger.ts\nImmutable SUM(Debits) == SUM(Credits)"]
        AI["AI Financial Intelligence\nRead-Only Advisory"]
    end

    subgraph Gateways["Licensed Payment Partners"]
        KSA["Moyasar · Tap · PayTabs · APS\n(KSA mada + Apple Pay)"]
        Global["Stripe · Checkout.com · Adyen · Network Intl\n(UAE · NL iDEAL · BE Bancontact)"]
    end

    Channels --> Pay --> Gateways
    Pay --> Ledger
    Wallet --> Ledger
    UB --> Ledger
    Inv --> Ledger
    FX --> Pay
    FX --> UB
    FX --> Inv
    Ledger --> AI
```

## Financial Capability Matrix (Existing Audit → NL07)
- **Existing Preserved:** `payments.ts` (Stripe), `orders/+server.ts` (`Idempotency-Key`), `global/pricingEngine.ts` (centralized VAT/tiers), `b2b/resellerHierarchy.ts` (reseller hierarchy & commissions), `telecom/usageEngine.ts` (deduplicated CDRs).
- **Added in NL07:** Multi-gateway orchestration (8 providers, KSA `mada` routing), PCI raw-card rejection, velocity fraud guard, immutable double-entry ledger (`telebey_gl_journals`/`telebey_gl_lines`), closed-loop prepaid customer wallet, traceable usage-to-ledger billing, sequential invoicing & credit notes, automated reconciliation (`autoAdjustmentDisabled: true`), and read-only AI Financial Intelligence.
