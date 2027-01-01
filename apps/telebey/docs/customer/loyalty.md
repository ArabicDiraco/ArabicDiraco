# Customer Loyalty & Anti-Abuse Referral Program

Implemented in `src/lib/server/customer/loyaltyEngine.ts` and exposed at `GET/POST /api/v1/customer/loyalty`.

## 1. Tiers & Non-Monetary Rewards

- **Tiers:** `Explorer` (0+ pts), `Voyager` (500+ pts), `Global Pro` (2,000+ pts).
- **Referral Code:** Deterministic unique `TB-...` code per verified Telebey customer account.
- **Regulatory Safeguard (`monetaryWalletRewardsEnabled: false`):** Rewards are strictly non-monetary loyalty points (`250 pts`) and promotional data perks (`1024 MB` bonus data) that remain `pending_verification` until the referred user completes an eligible paid activation. Monetary cash or stored-value wallet rewards remain disabled pending formal financial/regulatory assessment.

## 2. Anti-Abuse Controls

- **Self-Referral Blocking:** Applying one's own referral code or email is rejected with HTTP `400 SELF_REFERRAL_BLOCKED`.
- **Duplicate Claim Blocking:** `UNIQUE (referred_user_id)` ensures an account can claim a referral only once; repeat attempts return HTTP `409 DUPLICATE_REFERRAL_BLOCKED`.
- **Monthly Velocity Cap:** Referrers are capped at `MAX_MONTHLY_REFERRALS = 10` per rolling 30-day window (`429 REFERRAL_VELOCITY_LIMIT`).
