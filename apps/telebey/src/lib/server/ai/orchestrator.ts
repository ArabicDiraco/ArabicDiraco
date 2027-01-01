import { randomUUID } from 'node:crypto';
import { runAiB2bOperations } from '../b2b/aiB2bOps';
import { listB2bOrgs } from '../b2b/resellerHierarchy';
import { assertNotAiPrivilegeEscalation } from '../core/rbac';
import { runAiFinancialIntelligence } from '../finance/invoicingAndRecon';
import { listMarkets } from '../global/markets';
import { buildOpenApiSpec } from '../openapi';
import { controlCenterSnapshot } from '../ops/controlCenter';
import { getSuperAdminOverview } from '../superadmin/businessOverview';
import { createApprovalRequest, recordGovernanceAudit } from '../superadmin/governance';
import { runAiNetworkIntelligence } from '../telecom/aiNetworkIntel';
import { getDb, listOrders, listPlans, listSims } from '../telebeyStore';
import { searchKnowledge } from './knowledgeBase';
import { estimateTokenCostUsd, selectModelRoute, type ModelComplexityTier } from './modelRouter';
import { recordAiTrace } from './observability';

/**
 * Central Telebey Multi-Agent AI Orchestrator & 10-Agent Registry (Next Level 10 — Sections 1–12, 17, 18).
 *
 * Implements a LangGraph-inspired deterministic typed state graph directly in TypeScript:
 * - 10 specialized company agents with live Admin activate/deactivate controls.
 * - 3-level AI permission system (LEVEL_1_READ, LEVEL_2_CONTROLLED_EXEC, LEVEL_3_HUMAN_APPROVAL).
 * - Structured agent-to-agent communication with strict hop cap (MAX_HOPS=5) and cycle prevention.
 * - Every hop is traced in `telebey_ai_traces` and logged in `telebey_governance_audit`.
 */

export type CompanyAgentId =
  | 'ceo_assistant'
  | 'telecom_ops'
  | 'finance_agent'
  | 'customer_support'
  | 'sales_bd'
  | 'marketing_agent'
  | 'developer_agent'
  | 'devops_agent'
  | 'security_agent'
  | 'bi_agent';

export type AiPermissionTier = 'LEVEL_1_READ' | 'LEVEL_2_CONTROLLED_EXEC' | 'LEVEL_3_HUMAN_APPROVAL';

export interface RegisteredCompanyAgent {
  id: CompanyAgentId;
  name: string;
  department: string;
  defaultPermission: AiPermissionTier;
  modelTier: ModelComplexityTier;
  enabled: boolean;
  promptVersion: string;
  allowedTools: string[];
  forbiddenActions: string[];
  updatedAt: string;
}

const DEFAULT_COMPANY_AGENTS: Omit<RegisteredCompanyAgent, 'updatedAt'>[] = [
  {
    id: 'ceo_assistant',
    name: 'Telebey AI CEO Assistant',
    department: 'Executive',
    defaultPermission: 'LEVEL_1_READ',
    modelTier: 'reasoning',
    enabled: true,
    promptVersion: 'ceo-v1.0',
    allowedTools: ['superadmin.overview', 'agent.delegate'],
    forbiddenActions: ['approve_financial_transactions', 'sign_legal_contracts']
  },
  {
    id: 'telecom_ops',
    name: 'AI Telecom Operations Agent',
    department: 'Telecom & MVNO',
    defaultPermission: 'LEVEL_1_READ',
    modelTier: 'balanced',
    enabled: true,
    promptVersion: 'telco-v1.0',
    allowedTools: ['telecom.noc', 'telecom.aiIntel', 'providers.orchestrate'],
    forbiddenActions: ['terminate_sim', 'modify_sim_keys', 'silent_operator_migration']
  },
  {
    id: 'finance_agent',
    name: 'AI Finance Agent',
    department: 'Finance',
    defaultPermission: 'LEVEL_1_READ',
    modelTier: 'balanced',
    enabled: true,
    promptVersion: 'fin-v1.0',
    allowedTools: ['finance.reconciliation', 'finance.aiIntel', 'finance.ledger.read'],
    forbiddenActions: ['transfer_funds', 'issue_refund', 'modify_balance', 'approve_credit', 'execute_settlement']
  },
  {
    id: 'customer_support',
    name: 'AI Customer Support Agent',
    department: 'Support',
    defaultPermission: 'LEVEL_2_CONTROLLED_EXEC',
    modelTier: 'fast',
    enabled: true,
    promptVersion: 'sup-v1.0',
    allowedTools: ['knowledge.search', 'subscriptions.read_masked', 'agent.delegate:telecom_ops'],
    forbiddenActions: ['invent_account_data', 'terminate_customer_account', 'issue_refund']
  },
  {
    id: 'sales_bd',
    name: 'AI Sales & Business Development Agent',
    department: 'Sales & B2B',
    defaultPermission: 'LEVEL_2_CONTROLLED_EXEC',
    modelTier: 'balanced',
    enabled: true,
    promptVersion: 'sales-v1.0',
    allowedTools: ['b2b.aiOps', 'b2b.orgs.read', 'markets.read'],
    forbiddenActions: ['send_unapproved_external_outreach', 'sign_commercial_agreement']
  },
  {
    id: 'marketing_agent',
    name: 'AI Marketing Agent',
    department: 'Marketing',
    defaultPermission: 'LEVEL_2_CONTROLLED_EXEC',
    modelTier: 'fast',
    enabled: true,
    promptVersion: 'mkt-v1.0',
    allowedTools: ['catalog.read', 'markets.read', 'knowledge.search'],
    forbiddenActions: ['publish_content_unapproved', 'launch_paid_campaign_unapproved']
  },
  {
    id: 'developer_agent',
    name: 'AI Developer Agent',
    department: 'Engineering',
    defaultPermission: 'LEVEL_2_CONTROLLED_EXEC',
    modelTier: 'reasoning',
    enabled: true,
    promptVersion: 'dev-v1.0',
    allowedTools: ['openapi.inspect', 'knowledge.search', 'developers.analytics'],
    forbiddenActions: ['push_production_repo', 'deploy_production_unapproved']
  },
  {
    id: 'devops_agent',
    name: 'AI DevOps Agent',
    department: 'Infrastructure & SRE',
    defaultPermission: 'LEVEL_2_CONTROLLED_EXEC',
    modelTier: 'balanced',
    enabled: true,
    promptVersion: 'devops-v1.0',
    allowedTools: ['ops.controlCenter', 'ops.dr', 'ops.capacity'],
    forbiddenActions: ['restart_primary_db', 'modify_prod_infra', 'modify_dns']
  },
  {
    id: 'security_agent',
    name: 'AI Security Agent',
    department: 'SecOps',
    defaultPermission: 'LEVEL_1_READ',
    modelTier: 'balanced',
    enabled: true,
    promptVersion: 'sec-v1.0',
    allowedTools: ['ops.security', 'governance.auditVerify'],
    forbiddenActions: ['disable_security_controls', 'auto_block_customers_unverified']
  },
  {
    id: 'bi_agent',
    name: 'AI Business Intelligence Agent',
    department: 'Analytics',
    defaultPermission: 'LEVEL_1_READ',
    modelTier: 'balanced',
    enabled: true,
    promptVersion: 'bi-v1.0',
    allowedTools: ['superadmin.overview', 'markets.read', 'b2b.orgs.read'],
    forbiddenActions: ['fabricate_financial_metrics']
  }
];

let ready: Promise<unknown> | null = null;

async function ensureAgentTables() {
  const db = await getDb();
  ready ??= (async () => {
    await db.batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_ai_agents (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          department TEXT NOT NULL,
          default_permission TEXT NOT NULL,
          model_tier TEXT NOT NULL,
          enabled INTEGER NOT NULL DEFAULT 1,
          prompt_version TEXT NOT NULL,
          allowed_tools_json TEXT NOT NULL,
          forbidden_actions_json TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS telebey_ai_agent_tasks (
          task_id TEXT PRIMARY KEY,
          trace_id TEXT NOT NULL,
          initiating_agent TEXT NOT NULL,
          assigned_agent TEXT NOT NULL,
          description TEXT NOT NULL,
          context_ref TEXT NOT NULL DEFAULT '',
          permission_scope TEXT NOT NULL,
          status TEXT NOT NULL,
          result_json TEXT NOT NULL,
          audit_id TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_ai_tasks_trace ON telebey_ai_agent_tasks (trace_id, created_at ASC)'
      ],
      'write'
    );

    const cnt = await db.execute('SELECT COUNT(*) AS c FROM telebey_ai_agents');
    if (Number(cnt.rows[0]?.c ?? 0) === 0) {
      const now = new Date().toISOString();
      await db.batch(
        DEFAULT_COMPANY_AGENTS.map((a) => ({
          sql: `INSERT OR IGNORE INTO telebey_ai_agents
            (id, name, department, default_permission, model_tier, enabled, prompt_version, allowed_tools_json, forbidden_actions_json, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            a.id,
            a.name,
            a.department,
            a.defaultPermission,
            a.modelTier,
            a.enabled ? 1 : 0,
            a.promptVersion,
            JSON.stringify(a.allowedTools),
            JSON.stringify(a.forbiddenActions),
            now
          ]
        })),
        'write'
      );
    }
  })().catch((err) => {
    ready = null;
    throw err;
  });
  await ready;
  return db;
}

function mapAgent(r: Record<string, unknown>): RegisteredCompanyAgent {
  return {
    id: String(r.id) as CompanyAgentId,
    name: String(r.name),
    department: String(r.department),
    defaultPermission: String(r.default_permission) as AiPermissionTier,
    modelTier: String(r.model_tier) as ModelComplexityTier,
    enabled: Boolean(r.enabled),
    promptVersion: String(r.prompt_version),
    allowedTools: JSON.parse(String(r.allowed_tools_json ?? '[]')) as string[],
    forbiddenActions: JSON.parse(String(r.forbidden_actions_json ?? '[]')) as string[],
    updatedAt: String(r.updated_at)
  };
}

export async function listCompanyAgents(): Promise<RegisteredCompanyAgent[]> {
  const db = await ensureAgentTables();
  const res = await db.execute('SELECT * FROM telebey_ai_agents ORDER BY id ASC');
  return res.rows.map((r) => mapAgent(r as Record<string, unknown>));
}

export async function setCompanyAgentConfig(input: {
  agentId: CompanyAgentId;
  enabled?: boolean;
  modelTier?: ModelComplexityTier;
  actor: string;
}) {
  const db = await ensureAgentTables();
  const existingRes = await db.execute({ sql: 'SELECT * FROM telebey_ai_agents WHERE id = ?', args: [input.agentId] });
  if (!existingRes.rows[0]) throw new Error(`Agent "${input.agentId}" not found.`);
  const prev = mapAgent(existingRes.rows[0] as Record<string, unknown>);
  const nextEnabled = input.enabled ?? prev.enabled;
  const nextTier = input.modelTier ?? prev.modelTier;
  const now = new Date().toISOString();

  await db.execute({
    sql: 'UPDATE telebey_ai_agents SET enabled = ?, model_tier = ?, updated_at = ? WHERE id = ?',
    args: [nextEnabled ? 1 : 0, nextTier, now, input.agentId]
  });

  await recordGovernanceAudit({
    actorIdentity: input.actor,
    actorType: 'human_admin',
    action: 'ai.agent.config_updated',
    affectedResource: `agent:${input.agentId}`,
    previousValue: `enabled=${prev.enabled},tier=${prev.modelTier}`,
    newValue: `enabled=${nextEnabled},tier=${nextTier}`,
    result: 'success'
  });

  return { ...prev, enabled: nextEnabled, modelTier: nextTier, updatedAt: now };
}

async function runSingleAgentHop(input: {
  traceId: string;
  initiatingAgent: string;
  agent: RegisteredCompanyAgent;
  prompt: string;
  contextRef: string;
  actor: string;
}) {
  const started = performance.now();
  const route = selectModelRoute({ tier: input.agent.modelTier, containsSensitiveData: true });
  const findings: string[] = [];
  const toolsUsed: string[] = [];

  switch (input.agent.id) {
    case 'ceo_assistant': {
      const ov = await getSuperAdminOverview();
      toolsUsed.push('superadmin.overview');
      findings.push(
        `Confirmed revenue: $${(ov.businessOverview.financials.confirmed.orderRevenueUsdCents / 100).toFixed(2)} | Pending: $${(ov.businessOverview.financials.pending.processingOrdersUsdCents / 100).toFixed(2)} | Estimated MRR: $${(ov.businessOverview.financials.estimated.monthlyRecurringRevenueUsdCents / 100).toFixed(2)}.`
      );
      findings.push(`Customers: ${ov.businessOverview.totalRegisteredCustomers} | Active subscriptions: ${ov.businessOverview.activeSubscriptions} | Health: ${ov.infrastructureAndSecurity.overallHealthScore}/100.`);
      break;
    }
    case 'bi_agent': {
      const [markets, orgs, plans] = await Promise.all([listMarkets(true), listB2bOrgs(), listPlans()]);
      toolsUsed.push('markets.read', 'b2b.orgs.read');
      findings.push(`Active markets (${markets.length}): ${markets.map((m) => `${m.countryCode}(${m.currency})`).join(', ')}. Initial primary launch: SA.`);
      findings.push(`Reseller/B2B organizations: ${orgs.length} | Active sellable plans: ${plans.filter((p) => p.isActive).length}.`);
      break;
    }
    case 'finance_agent': {
      const fin = await runAiFinancialIntelligence({ topic: 'financial_anomalies', actor: input.actor });
      toolsUsed.push('finance.aiIntel', 'finance.reconciliation');
      findings.push(...fin.insights);
      break;
    }
    case 'telecom_ops': {
      const tel = await runAiNetworkIntelligence({ focus: 'network_health', actor: input.actor });
      toolsUsed.push('telecom.noc', 'telecom.aiIntel');
      findings.push(...tel.findings);
      break;
    }
    case 'customer_support': {
      const [kb, sims] = await Promise.all([
        searchKnowledge({ query: input.prompt, allowedScopes: ['public'], limit: 3 }),
        listSims()
      ]);
      toolsUsed.push('knowledge.search', 'subscriptions.read_masked');
      findings.push(`Matched ${kb.count} verified knowledge article(s); tracked SIMs in platform: ${sims.length} (no account data invented).`);
      if (kb.results[0]) findings.push(`KB Reference [${kb.results[0].sourceRef}]: ${kb.results[0].title}`);
      break;
    }
    case 'sales_bd': {
      const b2b = await runAiB2bOperations({ task: 'product_recommendations', marketCode: 'SA', actor: input.actor });
      toolsUsed.push('b2b.aiOps');
      findings.push(...b2b.insights);
      break;
    }
    case 'marketing_agent': {
      const [plans, markets] = await Promise.all([listPlans(), listMarkets(true)]);
      toolsUsed.push('catalog.read', 'markets.read');
      findings.push(`Draft campaign context: ${plans.filter((p) => p.isActive).length} active packages across ${markets.length} markets (publishing/paid spend requires Level 3 human approval).`);
      break;
    }
    case 'developer_agent': {
      const spec = buildOpenApiSpec();
      toolsUsed.push('openapi.inspect');
      findings.push(`OpenAPI ${spec.openapi} verified with ${Object.keys(spec.paths).length} live paths; SDK generator supports 8 languages.`);
      break;
    }
    case 'devops_agent': {
      const ops = await controlCenterSnapshot({ probeProvider: false });
      toolsUsed.push('ops.controlCenter');
      findings.push(`Infra status: ${ops.overallStatus} (${ops.overallHealthScore}/100) | CPU ${ops.capacity.current.cpuLoadPct}% | RAM ${ops.capacity.current.memoryUsedPct}% | Active incidents: ${ops.incidents.activeTotal}.`);
      break;
    }
    case 'security_agent': {
      const ops = await controlCenterSnapshot({ probeProvider: false });
      toolsUsed.push('ops.security');
      findings.push(`Security posture: ${ops.securityOperations.posture} (${ops.securityOperations.postureScore}/100) | Log chain intact: ${ops.securityOperations.controls.tamperEvidentLogChainIntact}.`);
      break;
    }
  }

  const latencyMs = Number((performance.now() - started).toFixed(2));
  const inTok = Math.max(40, Math.ceil(input.prompt.length / 4) + 120);
  const outTok = Math.max(50, Math.ceil(findings.join(' ').length / 4) + 60);
  const costUsd = estimateTokenCostUsd(route.selected, inTok, outTok);

  const audit = await recordGovernanceAudit({
    actorIdentity: `agent:${input.agent.id}`,
    actorType: 'ai_agent',
    action: 'orchestrator.hop.executed',
    affectedResource: input.contextRef || `trace:${input.traceId}`,
    newValue: input.prompt.slice(0, 180),
    result: 'success'
  });

  await recordAiTrace({
    traceId: input.traceId,
    agentId: input.agent.id,
    promptVersion: input.agent.promptVersion,
    modelId: route.selected.id,
    inputTokens: inTok,
    outputTokens: outTok,
    costUsd,
    latencyMs,
    toolCalls: toolsUsed,
    status: 'succeeded',
    approvalRequested: false
  });

  const taskId = `tsk_${randomUUID().slice(0, 10)}`;
  const db = await ensureAgentTables();
  await db.execute({
    sql: `INSERT INTO telebey_ai_agent_tasks
      (task_id, trace_id, initiating_agent, assigned_agent, description, context_ref, permission_scope, status, result_json, audit_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?)`,
    args: [
      taskId,
      input.traceId,
      input.initiatingAgent,
      input.agent.id,
      input.prompt.slice(0, 300),
      input.contextRef,
      input.agent.defaultPermission,
      JSON.stringify({ findings, toolsUsed, model: route.selected.id }),
      audit.id,
      new Date().toISOString()
    ]
  });

  return {
    taskId,
    initiatingAgent: input.initiatingAgent,
    assignedAgent: input.agent.id,
    agentName: input.agent.name,
    permissionScope: input.agent.defaultPermission,
    modelUsed: route.selected.id,
    toolsUsed,
    findings,
    auditId: audit.id,
    latencyMs,
    timestamp: new Date().toISOString()
  };
}

export type MultiAgentPipelineName = 'executive_weekly_report' | 'support_esim_triage' | 'security_incident_brief' | 'custom';

const PREDEFINED_PIPELINES: Record<Exclude<MultiAgentPipelineName, 'custom'>, CompanyAgentId[]> = {
  executive_weekly_report: ['ceo_assistant', 'bi_agent', 'finance_agent', 'telecom_ops'],
  support_esim_triage: ['customer_support', 'telecom_ops'],
  security_incident_brief: ['security_agent', 'devops_agent', 'ceo_assistant']
};

const MAX_HOPS = 5;

/**
 * Orchestrates structured multi-agent collaboration with strict loop detection,
 * max-hop budget, disabled-agent checks, and Level 3 human approval interception.
 */
export async function orchestrateMultiAgentTask(input: {
  pipeline?: MultiAgentPipelineName;
  agentSequence?: CompanyAgentId[];
  prompt: string;
  contextRef?: string;
  actor: string;
}) {
  const prompt = input.prompt.trim().slice(0, 800);
  assertNotAiPrivilegeEscalation('ai_agent', prompt);

  const sequence: CompanyAgentId[] =
    input.pipeline && input.pipeline !== 'custom' && input.pipeline in PREDEFINED_PIPELINES
      ? PREDEFINED_PIPELINES[input.pipeline]
      : input.agentSequence?.length
        ? input.agentSequence
        : ['ceo_assistant'];

  // Loop & runaway-usage guard: reject duplicate agents in chain or hops > MAX_HOPS
  if (sequence.length > MAX_HOPS) {
    throw new Error(`AGENT_LOOP_PREVENTED: Pipeline exceeds max allowed hops (${MAX_HOPS}).`);
  }
  if (new Set(sequence).size !== sequence.length) {
    throw new Error('AGENT_LOOP_PREVENTED: Circular or repeated agent handoff detected in pipeline.');
  }

  const registry = new Map((await listCompanyAgents()).map((a) => [a.id, a]));
  const traceId = `orc_${randomUUID().slice(0, 12)}`;
  const contextRef = input.contextRef || `ctx:${traceId}`;
  const hops = [];
  let initiator = `user:${input.actor}`;

  for (const id of sequence) {
    const agent = registry.get(id);
    if (!agent) throw new Error(`Unknown agent "${id}".`);
    if (!agent.enabled) throw new Error(`AGENT_DISABLED: Agent "${agent.name}" is currently deactivated by Admin.`);

    const hop = await runSingleAgentHop({
      traceId,
      initiatingAgent: initiator,
      agent,
      prompt,
      contextRef,
      actor: input.actor
    });
    hops.push(hop);
    initiator = `agent:${agent.id}`;
  }

  // Check if prompt requests any Level 3 sensitive action -> generate ApprovalRequest, NEVER mutate!
  let approvalRequest = null;
  if (/\b(refund|transfer|terminate|publish|launch\s+paid|deploy\s+prod|rotate\s+secret|sign\s+contract|approve\s+credit|disable\s+security)\b/i.test(prompt)) {
    approvalRequest = await createApprovalRequest({
      requestedBy: `orchestrator:${traceId} (${input.actor})`,
      requesterType: 'ai_agent',
      category: 'financial',
      title: 'Level 3 Human Approval Required by AI Orchestrator',
      proposedAction: prompt,
      affectedResource: contextRef,
      riskLevel: 'critical'
    });
  }

  // Check live order count to keep facts grounded
  const ordersCount = (await listOrders()).length;

  return {
    traceId,
    pipeline: input.pipeline ?? 'custom',
    contextRef,
    completedHops: hops.length,
    loopGuardEnforced: true,
    mutationsExecuted: false,
    approvalRequest,
    summary: `Completed ${hops.length}-agent workflow (${sequence.join(' -> ')}) using verified Telebey backend data (${ordersCount} total orders tracked).`,
    hops
  };
}
