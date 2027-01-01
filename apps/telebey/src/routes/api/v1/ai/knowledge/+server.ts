import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import {
  ingestKnowledgeDoc,
  searchKnowledge,
  type KnowledgeDoc
} from '$lib/server/ai/knowledgeBase';
import { canLocals } from '$lib/server/core/rbac';

/**
 * GET /api/v1/ai/knowledge — Permission-filtered, tenant-isolated knowledge retrieval.
 * Public callers can ONLY query `public` documents (any `tenant` param is ignored).
 * Authorized Admins can query `public`, `internal_admin`, and an explicitly requested `tenant:<id>`.
 */
export const GET: RequestHandler = async (event) => {
  const q = event.url.searchParams.get('q') ?? '';
  const limit = Number(event.url.searchParams.get('limit') ?? '8') || 8;
  const requestedTenant = (event.url.searchParams.get('tenant') ?? '').trim();

  const isAdmin = canLocals(event.locals, 'ai:agents_read') || canLocals(event.locals, 'system:metrics');
  const allowedScopes = ['public'];

  if (isAdmin) {
    allowedScopes.push('internal_admin');
    if (requestedTenant && /^[a-zA-Z0-9_-]{1,64}$/.test(requestedTenant)) {
      allowedScopes.push(`tenant:${requestedTenant}`);
    }
  }

  const data = await searchKnowledge({ query: q, allowedScopes, limit });
  return v1Ok(event, data, 200, { 'cache-control': 'private, no-store' });
};

/** POST /api/v1/ai/knowledge — Ingests an approved knowledge document with explicit tenantScope and retention policy. */
export const POST: RequestHandler = async (event) => {
  if (!canLocals(event.locals, 'system:config') && !canLocals(event.locals, 'ai:command')) {
    return v1Error(event, 403, 'FORBIDDEN', 'Requires system:config or ai:command permission to ingest knowledge.');
  }
  const body = (await event.request.json().catch(() => ({}))) as {
    title?: string;
    category?: KnowledgeDoc['category'];
    tenantScope?: string;
    sourceRef?: string;
    content?: string;
    retentionDays?: number;
  };
  if (!body.title?.trim() || !body.category || !body.content?.trim()) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'title, category, and content are required.');
  }
  const scope = (body.tenantScope ?? 'public').trim();
  if (scope !== 'public' && scope !== 'internal_admin' && !/^tenant:[a-zA-Z0-9_-]{1,64}$/.test(scope)) {
    return v1Error(event, 400, 'VALIDATION_ERROR', 'tenantScope must be "public", "internal_admin", or "tenant:<orgId>".');
  }

  const doc = await ingestKnowledgeDoc({
    title: body.title,
    category: body.category,
    tenantScope: scope,
    sourceRef: body.sourceRef,
    content: body.content,
    retentionDays: body.retentionDays
  });
  return v1Ok(event, { document: doc }, 201, { 'cache-control': 'private, no-store' });
};
