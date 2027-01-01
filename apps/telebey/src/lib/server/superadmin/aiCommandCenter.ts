import { randomUUID } from 'node:crypto';
import { runAiB2bOperations } from '../b2b/aiB2bOps';
import { listB2bOrgs } from '../b2b/resellerHierarchy';
import { assertNotAiPrivilegeEscalation } from '../core/rbac';
import { runAiFinancialIntelligence } from '../finance/invoicingAndRecon';
import { listPartners } from '../global/partnerEngine';
import { buildOpenApiSpec } from '../openapi';
import { controlCenterSnapshot } from '../ops/controlCenter';
import { runAiNetworkIntelligence } from '../telecom/aiNetworkIntel';
import { telecomNocSnapshot } from '../telecom/nocEngine';
import { getDb, listOrders, listSims } from '../telebeyStore';
import { getSuperAdminOverview } from './businessOverview';
import { createApprovalRequest, recordGovernanceAudit } from './governance';

/**
 * Super Admin 8-Agent AI Command Center & Natural-Language Command Interface
 * (Next Level 08 — Sections 8 & 9).
 *
 * Security Invariants:
 * - Every agent accesses ONLY controlled internal Telebey backend services.
 * - Zero unrestricted database or shell access.
 * - Agents NEVER grant themselves permissions, transfer funds, issue refunds,
 *   approve companies, or mutate production configs.
 * - Sensitive commands automatically generate a human `ApprovalRequest`.
 */

export type SuperAdminAgentId =
  | 'system_architect'
  | 'devops_assistant'
  | 'telecom_ops'
  | 'financial_analyst'
  | 'customer_support'
  | 'security_analyst'
  | 'business_intelligence'
  | 'api_engineer';

export interface AiAgentSpec {
  id: SuperAdminAgentId;
  number: number;
  name: string;
  responsibilities: string;
  allowedTools: string[];
  canMutateProduction: false;
  canSelfEscalatePermissions: false;
  requiresHumanApprovalForWrites: true;
}

export const AI_COMMAND_AGENTS: AiAgentSpec[] = [
  {
    id: 'system_architect',
    number: 1,
    name: 'System Architect',
    responsibilities: 'Analyzes backend architecture, OpenAPI contracts, modular boundaries, and technical debt.',
    allowedTools: ['openapi.inspect', 'controlCenter.read', 'rbac.read'],
    canMutateProduction: false,
    canSelfEscalatePermissions: false,
    requiresHumanApprovalForWrites: true
  },
  {
    id: 'devops_assistant',
    number: 2,
    name: 'DevOps Assistant',
    responsibilities: 'Analyzes server health, CPU/RAM/disk, deployments, incidents, queues, and infrastructure performance.',
    allowedTools: ['ops.controlCenter', 'ops.capacity', 'ops.dr', 'ops.incidents'],
    canMutateProduction: false,
    canSelfEscalatePermissions: false,
    requiresHumanApprovalForWrites: true
  },
  {
    id: 'telecom_ops',
    number: 3,
    name: 'Telecom Operations Assistant',
    responsibilities: 'Analyzes SIM/eSIM lifecycles, provider connectivity, roaming, and subscription provisioning issues.',
    allowedTools: ['telecom.noc', 'telecom.aiIntel', 'providers.resilience'],
    canMutateProduction: false,
    canSelfEscalatePermissions: false,
    requiresHumanApprovalForWrites: true
  },
  {
    id: 'financial_analyst',
    number: 4,
    name: 'Financial Analyst',
    responsibilities: 'Analyzes confirmed vs pending revenue, wholesale margins, double-entry trial balance, and payment discrepancies.',
    allowedTools: ['finance.reconciliation', 'finance.aiIntel', 'finance.payments'],
    canMutateProduction: false,
    canSelfEscalatePermissions: false,
    requiresHumanApprovalForWrites: true
  },
  {
    id: 'customer_support',
    number: 5,
    name: 'Customer Support Assistant',
    responsibilities: 'Assists authorized support staff with PII-masked subscription, order, and provisioning case triage.',
    allowedTools: ['customers.summary', 'subscriptions.read'],
    canMutateProduction: false,
    canSelfEscalatePermissions: false,
    requiresHumanApprovalForWrites: true
  },
  {
    id: 'security_analyst',
    number: 6,
    name: 'Security Analyst',
    responsibilities: 'Analyzes tamper-evident security logs, unauthorized rejections, webhook anomalies, and configuration drift.',
    allowedTools: ['ops.security', 'governance.auditVerify'],
    canMutateProduction: false,
    canSelfEscalatePermissions: false,
    requiresHumanApprovalForWrites: true
  },
  {
    id: 'business_intelligence',
    number: 7,
    name: 'Business Intelligence Agent',
    responsibilities: 'Analyzes multi-country (SA/AE/NL/BE/EU) performance, reseller hierarchies, and executive reports.',
    allowedTools: ['superadmin.overview', 'b2b.aiOps', 'b2b.orgs'],
    canMutateProduction: false,
    canSelfEscalatePermissions: false,
    requiresHumanApprovalForWrites: true
  },
  {
    id: 'api_engineer',
    number: 8,
    name: 'API Engineering Assistant',
    responsibilities: 'Analyzes API errors, latency, partner quotas, webhook failures, and OpenAPI 3.1 / TM Forum coverage.',
    allowedTools: ['openapi.inspect', 'telemetry.read', 'partners.usage'],
    canMutateProduction: false,
    canSelfEscalatePermissions: false,
    requiresHumanApprovalForWrites: true
  }
];

let ready: Promise<unknown> | null = null;

async function ensureAgentLogTable() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_ai_agent_logs (
          id TEXT PRIMARY KEY,
          agent_id TEXT NOT NULL,
          actor TEXT NOT NULL,
          command TEXT NOT NULL,
          observations_count INTEGER NOT NULL DEFAULT 0,
          approval_id TEXT NOT NULL DEFAULT '',
          duration_ms REAL NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_ai_agent_logs_time ON telebey_ai_agent_logs (created_at DESC)'
      ],
      'write'
    )
    .catch((err) => {
      ready = null;
      throw err;
    });
  await ready;
  return db;
}

function detectAgentFromCommand(command: string, explicitAgent?: SuperAdminAgentId): SuperAdminAgentId {
  if (explicitAgent && AI_COMMAND_AGENTS.some((a) => a.id === explicitAgent)) return explicitAgent;
  const q = command.toLowerCase();
  if (/provider|esim|sim|roam|provisioning|usage|mvno|network/.test(q)) return 'telecom_ops';
  if (/revenue|margin|invoice|refund|payment|billing|ledger|reconcil|sar|saudi|aed/.test(q)) return 'financial_analyst';
  if (/reseller|distributor|partner|sales|growth|market/.test(q)) return 'business_intelligence';
  if (/api|latency|error|24 hour|openapi|tmf|webhook/.test(q)) return 'api_engineer';
  if (/security|attack|login|fraud|audit|vulnerab|drift/.test(q)) return 'security_analyst';
  if (/server|cpu|ram|disk|deploy|backup|incident|queue|docker/.test(q)) return 'devops_assistant';
  if (/customer|ticket|support|case/.test(q)) return 'customer_support';
  return 'system_architect';
}

function isSensitiveMutationRequest(command: string): boolean {
  return /\b(refund|transfer|delete|drop|rotate\s+secret|approve\s+company|grant\s+admin|change\s+firewall|restart\s+database|modify\s+dns|payout)\b/i.test(
    command
  );
}

export async function executeAiCommand(input: {
  command: string;
  agentId?: SuperAdminAgentId;
  actor: string;
}) {
  const started = performance.now();
  const command = input.command.trim().slice(0, 600);
  const agentId = detectAgentFromCommand(command, input.agentId);
  const agent = AI_COMMAND_AGENTS.find((a) => a.id === agentId)!;

  // Hard anti-escalation check
  assertNotAiPrivilegeEscalation('ai_agent', command);

  const observations: string[] = [];
  const recommendations: string[] = [];
  const completedActions: string[] = [`Executed read-only telemetry query via Agent #${agent.number} (${agent.name}).`];
  let approvalRequest: Awaited<ReturnType<typeof createApprovalRequest>> | null = null;

  switch (agentId) {
    case 'telecom_ops': {
      const [noc, intel] = await Promise.all([
        telecomNocSnapshot(false),
        runAiNetworkIntelligence({
          focus: /usage/i.test(command) ? 'abnormal_usage' : /provision|esim/i.test(command) ? 'provisioning_failures' : 'provider_outage_prediction',
          actor: input.actor
        })
      ]);
      observations.push(`NOC status: ${noc.nocStatus} | Active provider: ${noc.providerConnectivity.activeProviderId} | Provider errors: ${noc.providerConnectivity.providerErrorsTotal}.`);
      observations.push(...intel.findings);
      const unhealthy = noc.providerConnectivity.providers.filter((p) => p.status !== 'healthy' && p.status !== 'standby');
      observations.push(`Providers experiencing connectivity issues: ${unhealthy.length === 0 ? 'None currently degraded.' : unhealthy.map((u) => `${u.id} (${u.status})`).join(', ')}`);
      recommendations.push(...intel.riskSignals.map((r) => r.recommendation));
      if (recommendations.length === 0) recommendations.push('All telecom providers and SIM/eSIM pipelines are within normal thresholds.');
      break;
    }

    case 'financial_analyst': {
      const [overview, finIntel] = await Promise.all([
        getSuperAdminOverview({ country: /saudi|ksa|\bsa\b/i.test(command) ? 'SA' : undefined }),
        runAiFinancialIntelligence({ topic: /fail/i.test(command) ? 'payment_failures' : 'revenue_and_margins', actor: input.actor })
      ]);
      observations.push(`Confirmed order revenue (USD cents): ${overview.businessOverview.financials.confirmed.orderRevenueUsdCents} | Pending: ${overview.businessOverview.financials.pending.processingOrdersUsdCents}.`);
      observations.push(`Double-entry trial balance clean: ${overview.financialCenter.trialBalanceClean} | Reconciliation: ${overview.financialCenter.reconciliationStatus}.`);
      observations.push(...finIntel.insights);
      recommendations.push('Use /api/v1/finance/invoices for audit-ready sequential VAT reporting and /api/v1/finance/reconciliation before settlements.');
      break;
    }

    case 'business_intelligence': {
      const [orgs, b2bIntel] = await Promise.all([
        listB2bOrgs(),
        runAiB2bOperations({ task: 'sales_and_reseller_report', marketCode: /uae|ae/i.test(command) ? 'AE' : 'SA', actor: input.actor })
      ]);
      const sorted = [...orgs].sort((a, b) => b.balanceMinor - a.balanceMinor).slice(0, 5);
      observations.push(...b2bIntel.insights);
      observations.push(
        sorted.length > 0
          ? `Top registered resellers/distributors by balance: ${sorted.map((o) => `${o.name} (${o.level}, ${o.currency} ${(o.balanceMinor / 100).toFixed(2)})`).join('; ')}.`
          : 'No resellers onboarded yet.'
      );
      recommendations.push(...b2bIntel.recommendations.map((r) => r.title));
      break;
    }

    case 'api_engineer': {
      const [ops, partners] = await Promise.all([controlCenterSnapshot({ probeProvider: false }), listPartners()]);
      const spec = buildOpenApiSpec();
      observations.push(`OpenAPI 3.1 documented endpoints: ${Object.keys(spec.paths).length} | Total HTTP requests: ${ops.capacity.current.httpRequestsTotal} | Avg latency: ${ops.capacity.current.httpAvgLatencyMs}ms.`);
      observations.push(`Webhook signature rejections: ${ops.securityOperations.signals.webhookSignatureFailures} | Active API partners: ${partners.length}.`);
      recommendations.push('Monitor p95 latency and partner quota utilization via Grafana Autonomous Ops dashboard.');
      break;
    }

    case 'security_analyst': {
      const ops = await controlCenterSnapshot({ probeProvider: false });
      observations.push(`Security posture: ${ops.securityOperations.posture} (${ops.securityOperations.postureScore}/100).`);
      observations.push(`Tamper-evident log chain intact: ${ops.securityOperations.controls.tamperEvidentLogChainIntact} | Unauthorized 401/403 count: ${ops.securityOperations.signals.unauthorizedHttpRejections}.`);
      recommendations.push('Review high-severity security events before requesting any Level 3 firewall policy changes.');
      break;
    }

    case 'devops_assistant': {
      const ops = await controlCenterSnapshot({ probeProvider: false });
      observations.push(`Infrastructure status: ${ops.overallStatus} (${ops.overallHealthScore}/100 across ${ops.componentCount} components).`);
      observations.push(`Host CPU ${ops.capacity.current.cpuLoadPct}%, RAM ${ops.capacity.current.memoryUsedPct}%, Disk ${ops.capacity.current.diskUsedPct}%, Active incidents: ${ops.incidents.activeTotal}.`);
      recommendations.push(...ops.capacity.recommendations.map((r) => r.title));
      break;
    }

    case 'customer_support': {
      const [orders, sims] = await Promise.all([listOrders(), listSims()]);
      const pendingSims = sims.filter((s) => s.status === 'pending' || s.status === 'blocked').length;
      observations.push(`Total customer orders: ${orders.length} | SIMs needing attention (pending/blocked): ${pendingSims}.`);
      recommendations.push('Use Customer Management Center search for authorized case triage (PII access is audit-logged).');
      break;
    }

    case 'system_architect':
    default: {
      const spec = buildOpenApiSpec();
      const ops = await controlCenterSnapshot({ probeProvider: false });
      observations.push(`Modular Telebey Core healthy (${ops.overallHealthScore}/100) exposing ${Object.keys(spec.paths).length} versioned /api/v1 endpoints with zero duplicated legacy services.`);
      recommendations.push('Preserve modular monolith boundaries until sustained throughput exceeds single-node capacity thresholds.');
      break;
    }
  }

  // Sensitive command? Generate a formal human approval request — NEVER execute autonomously!
  if (isSensitiveMutationRequest(command)) {
    approvalRequest = await createApprovalRequest({
      requestedBy: `agent:${agent.id} (via ${input.actor})`,
      requesterType: 'ai_agent',
      category: agentId === 'financial_analyst' ? 'financial' : agentId === 'security_analyst' ? 'security' : 'infrastructure',
      title: `Sensitive AI Command Blocked Pending Approval`,
      proposedAction: command,
      affectedResource: `superadmin:${agent.id}`,
      riskLevel: 'critical'
    });
    recommendations.unshift(`Sensitive action blocked autonomously. Created human approval request ${approvalRequest.id}.`);
  }

  const durationMs = Number((performance.now() - started).toFixed(2));
  const db = await ensureAgentLogTable();
  const logId = `ailog_${randomUUID().slice(0, 10)}`;
  await db.execute({
    sql: 'INSERT INTO telebey_ai_agent_logs (id, agent_id, actor, command, observations_count, approval_id, duration_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    args: [logId, agent.id, input.actor, command, observations.length, approvalRequest?.id ?? '', durationMs, new Date().toISOString()]
  });

  await recordGovernanceAudit({
    actorIdentity: `agent:${agent.id}`,
    actorType: 'ai_agent',
    action: 'ai.command.executed',
    affectedResource: `superadmin:${agent.id}`,
    newValue: command.slice(0, 200),
    approvalRef: approvalRequest?.id ?? '',
    result: approvalRequest ? 'pending_approval' : 'success'
  });

  return {
    logId,
    executedAt: new Date().toISOString(),
    durationMs,
    agent: { id: agent.id, number: agent.number, name: agent.name },
    command,
    observations,
    recommendations,
    completedActions,
    approvalRequest,
    guardrails: {
      mutationsExecuted: false,
      unrestrictedDbAccess: false,
      shellAccess: false,
      selfPrivilegeEscalationBlocked: true
    }
  };
}

export async function listAiAgentActivity(limit = 30) {
  const db = await ensureAgentLogTable();
  const [recentRes, usageRes] = await Promise.all([
    db.execute({ sql: 'SELECT * FROM telebey_ai_agent_logs ORDER BY created_at DESC LIMIT ?', args: [Math.min(limit, 100)] }),
    db.execute('SELECT agent_id, COUNT(*) AS calls, ROUND(AVG(duration_ms), 1) AS avg_ms FROM telebey_ai_agent_logs GROUP BY agent_id')
  ]);

  const usageByAgent: Record<string, { calls: number; avgDurationMs: number }> = {};
  for (const r of usageRes.rows) {
    usageByAgent[String(r.agent_id)] = { calls: Number(r.calls), avgDurationMs: Number(r.avg_ms ?? 0) };
  }

  return {
    agents: AI_COMMAND_AGENTS.map((a) => ({
      ...a,
      usage: usageByAgent[a.id] ?? { calls: 0, avgDurationMs: 0 }
    })),
    recentActivity: recentRes.rows.map((r) => ({
      id: String(r.id),
      agentId: String(r.agent_id),
      actor: String(r.actor),
      command: String(r.command),
      observationsCount: Number(r.observations_count),
      approvalId: String(r.approval_id ?? ''),
      durationMs: Number(r.duration_ms),
      createdAt: String(r.created_at)
    }))
  };
}
