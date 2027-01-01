/**
 * Centralized AI Model Routing & Cost Governance Layer (Next Level 10 — Section 14).
 * Compatible with LiteLLM (`LITELLM_BASE_URL` / `AI_GATEWAY_URL`) with deterministic fallback,
 * task-complexity tiering, data-protection allowlists, and token cost estimation.
 */

export type ModelComplexityTier = 'fast' | 'balanced' | 'reasoning';

export interface ModelRouteProfile {
  id: string;
  tier: ModelComplexityTier;
  provider: string;
  modelName: string;
  fallbackModelId: string | null;
  approvedForSensitiveData: boolean;
  inputCostUsdPer1k: number;
  outputCostUsdPer1k: number;
  maxTokensPerReq: number;
  available: boolean;
}

export const MODEL_ROUTES: ModelRouteProfile[] = [
  {
    id: 'telebey-local-deterministic',
    tier: 'fast',
    provider: 'telebey-internal',
    modelName: 'telebey-grounded-engine-v1',
    fallbackModelId: null,
    approvedForSensitiveData: true,
    inputCostUsdPer1k: 0,
    outputCostUsdPer1k: 0,
    maxTokensPerReq: 32000,
    available: true
  },
  {
    id: 'gateway-fast',
    tier: 'fast',
    provider: 'litellm-approved-eu-gcc',
    modelName: 'gemini-2.5-flash',
    fallbackModelId: 'telebey-local-deterministic',
    approvedForSensitiveData: true,
    inputCostUsdPer1k: 0.00015,
    outputCostUsdPer1k: 0.0006,
    maxTokensPerReq: 64000,
    available: Boolean((process.env.LITELLM_BASE_URL || process.env.AI_GATEWAY_URL || '').trim())
  },
  {
    id: 'gateway-balanced',
    tier: 'balanced',
    provider: 'litellm-approved-eu-gcc',
    modelName: 'gemini-2.5-pro',
    fallbackModelId: 'gateway-fast',
    approvedForSensitiveData: true,
    inputCostUsdPer1k: 0.00125,
    outputCostUsdPer1k: 0.005,
    maxTokensPerReq: 128000,
    available: Boolean((process.env.LITELLM_BASE_URL || process.env.AI_GATEWAY_URL || '').trim())
  },
  {
    id: 'external-unapproved-demo',
    tier: 'reasoning',
    provider: 'third-party-unapproved',
    modelName: 'external-public-model',
    fallbackModelId: 'telebey-local-deterministic',
    approvedForSensitiveData: false,
    inputCostUsdPer1k: 0.003,
    outputCostUsdPer1k: 0.015,
    maxTokensPerReq: 128000,
    available: false
  }
];

export function selectModelRoute(input: {
  tier: ModelComplexityTier;
  containsSensitiveData: boolean;
  preferredModelId?: string;
}) {
  const candidates = MODEL_ROUTES.filter((m) => (!input.containsSensitiveData || m.approvedForSensitiveData) && m.available);
  const preferred = input.preferredModelId ? candidates.find((m) => m.id === input.preferredModelId) : undefined;
  const tierMatch = candidates.find((m) => m.tier === input.tier);
  const chosen = preferred ?? tierMatch ?? MODEL_ROUTES[0];

  return {
    selected: chosen,
    usedFallback: Boolean(input.preferredModelId && preferred?.id !== input.preferredModelId) || chosen.id === 'telebey-local-deterministic',
    litellmConfigured: Boolean((process.env.LITELLM_BASE_URL || process.env.AI_GATEWAY_URL || '').trim()),
    dataProtectionEnforced: input.containsSensitiveData ? chosen.approvedForSensitiveData : true
  };
}

export function estimateTokenCostUsd(route: ModelRouteProfile, inputTokens: number, outputTokens: number): number {
  const cost = (inputTokens / 1000) * route.inputCostUsdPer1k + (outputTokens / 1000) * route.outputCostUsdPer1k;
  return Number(cost.toFixed(6));
}
