import { randomUUID } from 'node:crypto';
import { getDb } from '../telebeyStore';

/**
 * AI Execution Observability & Langfuse-Compatible Telemetry (Next Level 10 — Section 15).
 * Tracks executions, prompt versions, models, tokens, costs, latency, tool calls, and human approval rates.
 */

export interface AiTraceRecord {
  id: string;
  traceId: string;
  agentId: string;
  promptVersion: string;
  modelId: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
  toolCalls: string[];
  status: 'succeeded' | 'failed' | 'awaiting_approval';
  approvalRequested: boolean;
  createdAt: string;
}

let ready: Promise<unknown> | null = null;

async function ensureTraceTable() {
  const db = await getDb();
  ready ??= db
    .batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_ai_traces (
          id TEXT PRIMARY KEY,
          trace_id TEXT NOT NULL,
          agent_id TEXT NOT NULL,
          prompt_version TEXT NOT NULL,
          model_id TEXT NOT NULL,
          input_tokens INTEGER NOT NULL DEFAULT 0,
          output_tokens INTEGER NOT NULL DEFAULT 0,
          cost_usd REAL NOT NULL DEFAULT 0,
          latency_ms REAL NOT NULL DEFAULT 0,
          tool_calls_json TEXT NOT NULL DEFAULT '[]',
          status TEXT NOT NULL DEFAULT 'succeeded',
          approval_requested INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_ai_traces_agent ON telebey_ai_traces (agent_id, created_at DESC)'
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

export async function recordAiTrace(input: Omit<AiTraceRecord, 'id' | 'createdAt'>): Promise<AiTraceRecord> {
  const db = await ensureTraceTable();
  const id = `trc_${randomUUID().slice(0, 12)}`;
  const createdAt = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO telebey_ai_traces
      (id, trace_id, agent_id, prompt_version, model_id, input_tokens, output_tokens, cost_usd, latency_ms, tool_calls_json, status, approval_requested, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      input.traceId,
      input.agentId,
      input.promptVersion,
      input.modelId,
      Math.max(0, Math.floor(input.inputTokens)),
      Math.max(0, Math.floor(input.outputTokens)),
      Math.max(0, Number(input.costUsd)),
      Math.max(0, Number(input.latencyMs)),
      JSON.stringify(input.toolCalls),
      input.status,
      input.approvalRequested ? 1 : 0,
      createdAt
    ]
  });

  return { id, createdAt, ...input };
}

export async function getAiObservabilitySummary() {
  const db = await ensureTraceTable();
  const [totRes, byAgentRes, recentRes] = await Promise.all([
    db.execute(`SELECT
      COUNT(*) AS executions,
      COALESCE(SUM(input_tokens), 0) AS input_tokens,
      COALESCE(SUM(output_tokens), 0) AS output_tokens,
      COALESCE(SUM(cost_usd), 0) AS total_cost_usd,
      ROUND(AVG(latency_ms), 2) AS avg_latency_ms,
      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed_count,
      SUM(CASE WHEN approval_requested = 1 THEN 1 ELSE 0 END) AS approval_count
      FROM telebey_ai_traces`),
    db.execute(`SELECT agent_id, COUNT(*) AS calls, ROUND(AVG(latency_ms), 2) AS avg_ms, COALESCE(SUM(input_tokens + output_tokens), 0) AS tokens
      FROM telebey_ai_traces GROUP BY agent_id ORDER BY calls DESC`),
    db.execute('SELECT * FROM telebey_ai_traces ORDER BY created_at DESC LIMIT 25')
  ]);

  const t = totRes.rows[0];
  const executions = Number(t?.executions ?? 0);
  const approvalCount = Number(t?.approval_count ?? 0);

  return {
    langfuseExportConfigured: Boolean((process.env.LANGFUSE_BASE_URL ?? '').trim()),
    totals: {
      executions,
      inputTokens: Number(t?.input_tokens ?? 0),
      outputTokens: Number(t?.output_tokens ?? 0),
      totalCostUsd: Number(Number(t?.total_cost_usd ?? 0).toFixed(6)),
      avgLatencyMs: Number(t?.avg_latency_ms ?? 0),
      failedExecutions: Number(t?.failed_count ?? 0),
      approvalRequests: approvalCount,
      humanApprovalRatePct: executions > 0 ? Number(((approvalCount / executions) * 100).toFixed(1)) : 0
    },
    byAgent: byAgentRes.rows.map((r) => ({
      agentId: String(r.agent_id),
      calls: Number(r.calls),
      avgLatencyMs: Number(r.avg_ms ?? 0),
      totalTokens: Number(r.tokens ?? 0)
    })),
    recentTraces: recentRes.rows.map((r) => ({
      id: String(r.id),
      traceId: String(r.trace_id),
      agentId: String(r.agent_id),
      promptVersion: String(r.prompt_version),
      modelId: String(r.model_id),
      inputTokens: Number(r.input_tokens),
      outputTokens: Number(r.output_tokens),
      costUsd: Number(r.cost_usd),
      latencyMs: Number(r.latency_ms),
      toolCalls: JSON.parse(String(r.tool_calls_json ?? '[]')) as string[],
      status: String(r.status),
      approvalRequested: Boolean(r.approval_requested),
      createdAt: String(r.created_at)
    }))
  };
}
