# Smart Provider Routing, Double-Entry Settlement & 9-Agent Marketplace AI

## 1. Deterministic Smart Provider Routing (6 Policies)

`POST /api/v1/marketplace/routing` evaluates verified, in-stock offers using normalized EUR unit cost, reliability score, historical uptime %, activation success %, latency (ms), and exact country coverage under:
1. `lowest_cost`
2. `best_quality`
3. `preferred_supplier`
4. `geographic_priority`
5. `failover`
6. `contract_priority`

**Active Subscription Safety Invariant:** Routing returns `activeSubscriptionProtected: true` and `autoRerouteActiveSubscribers: false` — live customer lines are NEVER automatically migrated in a way that could interrupt connectivity without explicit human approval.

## 2. Immutable Double-Entry Settlement

- `POST /api/v1/marketplace/orders` requires an `Idempotency-Key` and creates orders strictly in `paymentStatus: 'pending'` and `provisioningStatus: 'awaiting_payment'`. Pending orders are NEVER reported as completed revenue.
- `confirm_settlement` (Finance/Super Admin only) posts a balanced double-entry journal (`SUM(debits) === SUM(credits)`):
  - **Debit:** `ASSET:MARKETPLACE_BUYER_CLEARING:<buyerId>` (`buyerTotalMinor`)
  - **Credit:** `LIABILITY:SUPPLIER_SETTLEMENT_PAYABLE:<supplierId>` (`supplierWholesaleTotalMinor`)
  - **Credit:** `REVENUE:TELEBEY_MARKETPLACE_MARGIN` (`platformMarginMinor`)
- Supplier capacity decrements atomically upon settlement, and `GET /api/v1/marketplace/analytics` strictly separates confirmed settled volume from pending orders.

## 3. 9-Agent Marketplace AI Intelligence

All 9 agents (`supplier_discovery`, `supplier_risk`, `pricing_intelligence`, `telecom_product_analysis`, `network_quality`, `procurement`, `fraud_detection`, `settlement_analysis`, `marketplace_support`) report explicit `dataSources` and `confidence` (`high`/`medium`/`low`), log traces in `telebey_ai_traces`, and never approve suppliers, release funds, or change production routing without a human `APR-...` approval request.
