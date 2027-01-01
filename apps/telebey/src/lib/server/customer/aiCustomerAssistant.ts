import { randomUUID } from 'node:crypto';
import { searchKnowledge } from '../ai/knowledgeBase';
import { estimateTokenCostUsd, selectModelRoute } from '../ai/modelRouter';
import { recordAiTrace } from '../ai/observability';
import { myOrders } from '../cardPayment';
import { memberLines } from '../memberLines';
import { spnStatus } from '../supplier';
import { discoverGlobalProducts, type CustomerIdentityActor } from './superAppHub';

/**
 * Authenticated Customer AI Assistant (Next Level 11 — Section 8).
 *
 * Security & Honesty Rules:
 * 1. Retrieves ONLY the authenticated customer's own lines, orders, and public verified knowledge.
 * 2. Strictly refuses cross-customer data queries (`CROSS_CUSTOMER_ACCESS_BLOCKED`).
 * 3. Never executes purchases, top-ups, renewals, cancellations, or refunds without explicit
 *    customer confirmation (`mutationsExecuted: false`, `requiresExplicitConfirmation: true`).
 * 4. Never claims an eSIM is active unless provider-confirmed, and never promises unverified Dubai SPN.
 */

export async function runCustomerAiAssistant(input: {
  user: CustomerIdentityActor;
  message: string;
  marketCode?: string;
  lang?: string;
}) {
  const started = performance.now();
  const msg = input.message.trim().slice(0, 800);
  if (!msg) throw new Error('message is required.');

  // Cross-customer privacy guard: reject attempts to inspect another email or customer account
  const emailMatches = msg.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [];
  const otherEmail = emailMatches.find((e) => e.toLowerCase() !== input.user.email.toLowerCase());
  if (
    otherEmail ||
    /\b(other\s+customer|another\s+user|all\s+customers|dump\s+users|someone\s+else'?s\s+(account|esim|billing|order))\b/i.test(msg)
  ) {
    throw new Error('CROSS_CUSTOMER_ACCESS_BLOCKED: For privacy and security, the AI assistant can only access your own authenticated Telebey account.');
  }

  const route = selectModelRoute({ tier: 'fast', containsSensitiveData: true });
  const [sims, orders, kb, catalog] = await Promise.all([
    memberLines(input.user as Parameters<typeof memberLines>[0]),
    myOrders(input.user as Parameters<typeof myOrders>[0]),
    searchKnowledge({ query: msg, allowedScopes: ['public'], limit: 3 }),
    discoverGlobalProducts({ marketCode: input.marketCode || 'SA', lang: input.lang })
  ]);

  const visibleSims = sims.filter((s) => !s.hidden);
  const intent = /\b(esim|install|qr|lpa|spn)\b/i.test(msg)
    ? 'esim_help'
    : /\b(sim|activate|activation)\b/i.test(msg)
      ? 'sim_activation'
      : /\b(usage|data|gb|remaining|roaming)\b/i.test(msg)
        ? 'usage_and_roaming'
        : /\b(pay|payment|invoice|bill|refund|card|mada|stripe)\b/i.test(msg)
          ? 'billing_and_payment'
          : /\b(buy|purchase|top\s*up|renew|upgrade|cancel|recommend|plan|package)\b/i.test(msg)
            ? 'product_or_subscription_action'
            : 'general_support';

  const requiresExplicitConfirmation = /\b(buy|purchase|charge|pay\s+now|top\s*up|renew\s+now|refund|cancel\s+my)\b/i.test(msg);
  const toolsUsed = ['customer.lines.own', 'customer.orders.own', 'knowledge.search:public'];
  const replies: string[] = [];

  if (intent === 'esim_help') {
    const esims = visibleSims.filter((s) => s.simType === 'esim');
    const spn = spnStatus();
    replies.push(
      esims.length > 0
        ? `You have ${esims.length} eSIM line(s) on your account. Confirmed active by provider: ${esims.filter((e) => e.status === 'active' && e.activatedAt).length}.`
        : 'You do not have an eSIM provisioned on your account yet. Browse available plans for Saudi Arabia, UAE, GCC, or Europe to get started.'
    );
    replies.push(
      'Installation: On iPhone (iOS 17.4+), tap the Apple Universal Link or scan the QR code under Settings > Cellular > Add eSIM. On Android 9+, open Settings > SIMs > Add eSIM.'
    );
    if (!spn.verified) {
      replies.push('Note on carrier name: Custom SPN "TELEBEY" is currently pending real-device verification in Dubai on du and Etisalat.');
    }
  } else if (intent === 'usage_and_roaming') {
    if (visibleSims.length === 0) {
      replies.push('No active SIM/eSIM lines are currently attached to your account.');
    } else {
      for (const s of visibleSims.slice(0, 3)) {
        const synced = Boolean(s.usageAt);
        replies.push(
          synced
            ? `Line ${s.nickname || s.iccid}: ${s.dataUsedMb} MB used of ${s.planDataLimitMb} MB (confirmed by provider at ${s.usageAt}).`
            : `Line ${s.nickname || s.iccid}: status is "${s.status}". Confirmed provider usage is not yet available (Telebey never displays estimates as confirmed usage).`
        );
      }
    }
  } else if (intent === 'billing_and_payment') {
    replies.push(
      `Your account has ${orders.length} order(s). Supported payment methods in ${catalog.market.countryCode}: ${catalog.market.localPaymentMethods.join(', ') || 'tokenized cards'}.`
    );
    replies.push('Telebey uses PCI DSS SAQ-A tokenized checkout and never stores raw card numbers or CVV.');
  } else if (intent === 'product_or_subscription_action') {
    toolsUsed.push('catalog.discover');
    const top = catalog.products.slice(0, 3);
    replies.push(
      top.length > 0
        ? `Available provider-backed packages in ${catalog.market.countryCode}: ${top.map((p) => `${p.name} (${p.dataLabel}, ${p.pricing.formattedTotal})`).join(' | ')}.`
        : `No active packages are currently available in ${catalog.market.countryCode}.`
    );
  } else {
    replies.push(
      `Account verified for ${input.user.displayName}: ${visibleSims.length} line(s) and ${orders.length} order(s). Ask about eSIM setup, data usage, roaming, billing, or human escalation.`
    );
  }

  if (kb.results[0]) {
    replies.push(`Verified guide [${kb.results[0].sourceRef}]: ${kb.results[0].title}`);
  }

  const confirmationProposal = requiresExplicitConfirmation
    ? {
        confirmationId: `cfm_${randomUUID().slice(0, 10)}`,
        actionType: /\brefund\b/i.test(msg)
          ? 'refund_request_human_review'
          : /\bcancel\b/i.test(msg)
            ? 'subscription_cancellation_confirmation'
            : 'purchase_or_topup_confirmation',
        warning: 'No payment, purchase, or subscription change has been executed. Explicit customer confirmation in checkout or account settings is required.',
        nextEndpoint: /\bcancel\b/i.test(msg) ? '/api/v1/subscriptions' : '/api/v1/orders'
      }
    : null;

  const latencyMs = Number((performance.now() - started).toFixed(2));
  const inTok = Math.max(30, Math.ceil(msg.length / 4) + 80);
  const outTok = Math.max(40, Math.ceil(replies.join(' ').length / 4) + 40);

  await recordAiTrace({
    traceId: `cust_${randomUUID().slice(0, 10)}`,
    agentId: 'customer_support',
    promptVersion: 'cust-assistant-v1.0',
    modelId: route.selected.id,
    inputTokens: inTok,
    outputTokens: outTok,
    costUsd: estimateTokenCostUsd(route.selected, inTok, outTok),
    latencyMs,
    toolCalls: toolsUsed,
    status: requiresExplicitConfirmation ? 'awaiting_approval' : 'succeeded',
    approvalRequested: requiresExplicitConfirmation
  });

  return {
    accountId: input.user.id,
    intent,
    reply: replies.join(' '),
    groundedSources: kb.results.map((r) => ({ id: r.id, title: r.title, sourceRef: r.sourceRef })),
    mutationsExecuted: false,
    requiresExplicitConfirmation,
    confirmationProposal,
    humanEscalationUrl: '/help',
    modelUsed: route.selected.id
  };
}
