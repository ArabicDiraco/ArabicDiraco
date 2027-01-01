import { randomUUID } from 'node:crypto';
import { getDb } from '../telebeyStore';

/**
 * Centralized AI Memory & Tenant-Isolated Knowledge Infrastructure (Next Level 10 — Section 13).
 *
 * Security & Isolation:
 * - Every document carries `tenantScope` (`public` | `internal_admin` | `tenant:<orgId>`).
 * - Retrieval strictly filters by caller's authorized scopes so private customer/tenant
 *   documents NEVER leak across unrelated organizations.
 * - pgvector-ready schema design for PostgreSQL 16 scale-out.
 */

export interface KnowledgeDoc {
  id: string;
  title: string;
  category: 'product' | 'api_docs' | 'architecture' | 'runbook' | 'policy' | 'support_kb' | 'provider';
  tenantScope: string; // 'public' | 'internal_admin' | 'tenant:<id>'
  sourceRef: string;
  content: string;
  retentionDays: number;
  updatedAt: string;
}

const SEED_DOCS: Omit<KnowledgeDoc, 'id' | 'updatedAt'>[] = [
  {
    title: 'Telebey eSIM Activation & Dubai SPN Policy',
    category: 'support_kb',
    tenantScope: 'public',
    sourceRef: '/docs/telecom/esim-provisioning.md',
    content:
      'Telebey eSIMs are provisioned exclusively through GSMA SAS-SM certified wholesale providers (Firsty, MirageTEL, Telnyx, Zetexa, Sudarva). Custom SPN TELEBEY is pending real Dubai testing on du and Etisalat across iPhone and Android.',
    retentionDays: 365
  },
  {
    title: 'Saudi Arabia & UAE Payment Gateway Routing Policy',
    category: 'policy',
    tenantScope: 'internal_admin',
    sourceRef: '/docs/finance/payment-orchestration.md',
    content:
      'Saudi Arabia SAR and mada payments route through SAMA-licensed Moyasar, Tap Payments, PayTabs, or APS because Stripe UAE does not natively support mada. All gateways operate in PCI DSS SAQ-A tokenized mode with zero raw PAN/CVV storage.',
    retentionDays: 365
  },
  {
    title: 'Telebey OAuth 2.0 Developer & Sandbox Integration Guide',
    category: 'api_docs',
    tenantScope: 'public',
    sourceRef: '/docs/developers/authentication.md',
    content:
      'External developers exchange client_id and client_secret at POST /api/v1/developers/oauth/token for scoped Bearer tokens (tb_tok_sbx_* or tb_tok_live_*). Production tokens are blocked from sandbox simulators, and production apps require human admin approval.',
    retentionDays: 365
  },
  {
    title: 'Autonomous Operations 3-Level Permission Runbook',
    category: 'runbook',
    tenantScope: 'internal_admin',
    sourceRef: '/docs/infrastructure/automation-permissions.md',
    content:
      'Level 1 Observe reads telemetry; Level 2 Controlled runs reversible cache clears and safe async job sweeps; Level 3 Human Approval blocks autonomous database restarts, DNS edits, firewall changes, refunds, credit approvals, and secret rotations.',
    retentionDays: 365
  }
];

let ready: Promise<unknown> | null = null;

async function ensureKnowledgeTable() {
  const db = await getDb();
  ready ??= (async () => {
    await db.batch(
      [
        `CREATE TABLE IF NOT EXISTS telebey_ai_knowledge (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          category TEXT NOT NULL,
          tenant_scope TEXT NOT NULL DEFAULT 'public',
          source_ref TEXT NOT NULL DEFAULT '',
          content TEXT NOT NULL,
          retention_days INTEGER NOT NULL DEFAULT 365,
          updated_at TEXT NOT NULL
        )`,
        'CREATE INDEX IF NOT EXISTS idx_telebey_ai_kb_scope ON telebey_ai_knowledge (tenant_scope, category)'
      ],
      'write'
    );

    const cnt = await db.execute('SELECT COUNT(*) AS c FROM telebey_ai_knowledge');
    if (Number(cnt.rows[0]?.c ?? 0) === 0) {
      const now = new Date().toISOString();
      await db.batch(
        SEED_DOCS.map((d, i) => ({
          sql: 'INSERT OR IGNORE INTO telebey_ai_knowledge (id, title, category, tenant_scope, source_ref, content, retention_days, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          args: [`kb_seed_${i + 1}`, d.title, d.category, d.tenantScope, d.sourceRef, d.content, d.retentionDays, now]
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

export async function ingestKnowledgeDoc(input: {
  title: string;
  category: KnowledgeDoc['category'];
  tenantScope: string;
  sourceRef?: string;
  content: string;
  retentionDays?: number;
}): Promise<KnowledgeDoc> {
  const db = await ensureKnowledgeTable();
  const id = `kb_${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const doc: KnowledgeDoc = {
    id,
    title: input.title.trim().slice(0, 200),
    category: input.category,
    tenantScope: input.tenantScope.trim().slice(0, 80),
    sourceRef: (input.sourceRef ?? '').trim().slice(0, 240),
    content: input.content.trim().slice(0, 8000),
    retentionDays: Math.max(7, Math.min(3650, Math.floor(input.retentionDays ?? 365))),
    updatedAt: now
  };

  await db.execute({
    sql: 'INSERT INTO telebey_ai_knowledge (id, title, category, tenant_scope, source_ref, content, retention_days, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    args: [doc.id, doc.title, doc.category, doc.tenantScope, doc.sourceRef, doc.content, doc.retentionDays, now]
  });
  return doc;
}

/** Permission-filtered semantic/keyword retrieval strictly enforcing tenant scope boundaries. */
export async function searchKnowledge(input: { query: string; allowedScopes: string[]; limit?: number }) {
  const db = await ensureKnowledgeTable();
  const scopes = input.allowedScopes.length ? input.allowedScopes : ['public'];
  const placeholders = scopes.map(() => '?').join(', ');
  const res = await db.execute({
    sql: `SELECT * FROM telebey_ai_knowledge WHERE tenant_scope IN (${placeholders}) ORDER BY updated_at DESC LIMIT 200`,
    args: scopes
  });

  const terms = input.query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);

  const scored = res.rows
    .map((r) => {
      const titleWords = String(r.title).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      const hayWords = `${String(r.title)} ${String(r.content)} ${String(r.category)}`.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      let score = 0;
      for (const t of terms) {
        if (hayWords.some((w) => w.startsWith(t))) score += titleWords.some((w) => w.startsWith(t)) ? 3 : 1;
      }
      return {
        id: String(r.id),
        title: String(r.title),
        category: String(r.category),
        tenantScope: String(r.tenant_scope),
        sourceRef: String(r.source_ref ?? ''),
        snippet: String(r.content).slice(0, 400),
        score,
        updatedAt: String(r.updated_at)
      };
    })
    .filter((d) => terms.length === 0 || d.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(input.limit ?? 8, 25));

  return {
    retrievalEngine: 'telebey-scoped-knowledge-v1 (pgvector-ready)',
    enforcedScopes: scopes,
    count: scored.length,
    results: scored
  };
}
