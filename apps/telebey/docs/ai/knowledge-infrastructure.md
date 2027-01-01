# AI Memory & Tenant-Isolated Knowledge Infrastructure

Telebey's knowledge layer (`src/lib/server/ai/knowledgeBase.ts`) provides grounded retrieval for support, developer, operations, and executive AI agents while strictly preventing cross-tenant data leakage.

## 1. Tenant Scope Isolation Model

Every indexed document in `telebey_ai_knowledge` is tagged with an explicit `tenant_scope`:

| Scope Value | Accessible By | Example Content |
|---|---|---|
| `public` | All callers (Website, Customer Support Agent, Public Developer Assistant) | eSIM activation guides, Dubai SPN policy, OAuth 2.0 developer docs |
| `internal_admin` | Authorized Telebey staff (`ai:agents_read` / `system:metrics`) only | Saudi/UAE payment routing policy, Autonomous Ops L1/L2/L3 runbooks |
| `tenant:<orgId>` | Authorized Admins explicitly scoping `?tenant=<orgId>` (or future org-bound tenant sessions) | Private reseller SLAs, wholesale rate schedules, enterprise onboarding notes |

**Zero-Leak Invariant:**
- Unauthenticated or `CUSTOMER` callers to `GET /api/v1/ai/knowledge?q=...&tenant=org_alpha` have the `tenant` parameter ignored; SQL filtering executes `WHERE tenant_scope IN ('public')`.
- Admin queries scoped to `?tenant=org_beta` execute `WHERE tenant_scope IN ('public', 'internal_admin', 'tenant:org_beta')` and can never read `tenant:org_alpha`.

## 2. Document Metadata & Retention

Every ingested document stores:
- `id` (`kb_...`)
- `category` (`product`, `api_docs`, `architecture`, `runbook`, `policy`, `support_kb`, `provider`)
- `source_ref` (canonical repo/runbook path for grounded citation)
- `retention_days` (bounded between `7` and `3650` days, default `365`)
- `updated_at` (ISO-8601 UTC timestamp)

## 3. PostgreSQL 16 + `pgvector` Scale-Out Path

The local SQLite index (`telebey_ai_knowledge`) mirrors the target PostgreSQL 16 table structure. When scaling beyond keyword-weighted scoring to dense semantic embeddings on PostgreSQL 16:
- Enable `CREATE EXTENSION IF NOT EXISTS vector;`
- Add `embedding vector(1536)` with an HNSW index (`USING hnsw (embedding vector_cosine_ops)`)
- Keep `WHERE tenant_scope = ANY($1)` as a mandatory pre-filter before similarity ranking so tenant isolation remains cryptographically enforced at the database layer.
