import { withCircuitBreaker } from '../core/resilience';
import { calculatePlanPrice, type PricingTier } from '../global/pricingEngine';
import { assertSafeOutboundUrl } from '../ssrf';
import type { ApiPlan } from '../telebeyStore';

/**
 * AGPL-Safe External CGRateS Rating & Charging Adapter (Next Level 05 — Sections 1–3 & 10).
 *
 * IMPORTANT LICENSE & ARCHITECTURE BOUNDARY:
 * - CGRateS (`github.com/cgrates/cgrates`) is licensed under AGPL-3.0.
 * - ZERO CGRateS source code is copied or embedded into Telebey's proprietary backend.
 * - When `CGRATES_RPC_URL` is configured, Telebey communicates strictly over HTTP JSON-RPC
 *   with an unmodified external CGRateS container, protected by SSRF guard + circuit breaker.
 * - When unconfigured (or unreachable), rating cleanly falls back to Telebey's native pricingEngine.ts.
 */

export interface CgratesRateResult {
  engine: 'cgrates-rpc' | 'telebey-native-fallback';
  tenant: string;
  account: string;
  destination: string;
  currency: string;
  totalMinor: number;
  vatMinor: number;
  rawCgratesCost?: unknown;
  fallbackReason?: string;
}

export function cgratesAdapterStatus() {
  const rpcUrl = (process.env.CGRATES_RPC_URL ?? '').trim();
  return {
    configured: Boolean(rpcUrl),
    licenseBoundary: 'AGPL-3.0 isolated external service over JSON-RPC (zero embedded vendor code)',
    fallbackEngine: 'telebey-native (pricingEngine.ts)'
  };
}

export async function rateEventWithCgratesOrNative(input: {
  tenant: string;
  account: string;
  destinationMarket: string;
  plan: Pick<ApiPlan, 'id' | 'code' | 'name' | 'priceCents'>;
  tier?: PricingTier;
  usageUnits?: number;
}): Promise<CgratesRateResult> {
  const rpcUrl = (process.env.CGRATES_RPC_URL ?? '').trim();

  if (rpcUrl) {
    try {
      const safeUrl = assertSafeOutboundUrl(rpcUrl, { allowHttp: process.env.NODE_ENV !== 'production' }).toString();
      const raw = await withCircuitBreaker('cgrates:rpc', async () => {
        const res = await fetch(safeUrl, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            id: 1,
            method: 'ApierSv1.GetCost',
            params: [
              {
                Tenant: input.tenant,
                Category: 'data',
                Subject: input.account,
                Destination: input.destinationMarket,
                AnswerTime: '*now',
                Usage: String(input.usageUnits ?? 1)
              }
            ]
          }),
          signal: AbortSignal.timeout(3000)
        });
        if (!res.ok) throw new Error(`CGRateS RPC HTTP ${res.status}`);
        return (await res.json()) as { result?: { Cost?: number }; error?: string | null };
      });

      if (!raw.error && typeof raw.result?.Cost === 'number') {
        return {
          engine: 'cgrates-rpc',
          tenant: input.tenant,
          account: input.account,
          destination: input.destinationMarket,
          currency: 'USD',
          totalMinor: Math.round(raw.result.Cost * 100),
          vatMinor: 0,
          rawCgratesCost: raw.result
        };
      }
    } catch (err) {
      const quote = await calculatePlanPrice({
        plan: input.plan,
        marketCode: input.destinationMarket,
        tier: input.tier ?? 'reseller_bronze',
        quantity: 1
      });
      return {
        engine: 'telebey-native-fallback',
        tenant: input.tenant,
        account: input.account,
        destination: quote.market,
        currency: quote.currency,
        totalMinor: quote.totalLocalMinor,
        vatMinor: quote.taxLocalMinor,
        fallbackReason: err instanceof Error ? err.message : 'CGRateS RPC unavailable'
      };
    }
  }

  const quote = await calculatePlanPrice({
    plan: input.plan,
    marketCode: input.destinationMarket,
    tier: input.tier ?? 'reseller_bronze',
    quantity: 1
  });
  return {
    engine: 'telebey-native-fallback',
    tenant: input.tenant,
    account: input.account,
    destination: quote.market,
    currency: quote.currency,
    totalMinor: quote.totalLocalMinor,
    vatMinor: quote.taxLocalMinor,
    fallbackReason: 'CGRATES_RPC_URL not configured — using Telebey native centralized pricing engine.'
  };
}
