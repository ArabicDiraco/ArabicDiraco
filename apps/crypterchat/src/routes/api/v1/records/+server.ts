import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
  findForbiddenPlaintextField,
  getMergedRecords,
  ingestZeroPlaintextRecord,
  recordContentRejection,
  type IngestRecordInput
} from '$lib/server/chatscanEngine';
import { recordApiLog, validateBearerApiKey } from '$lib/server/crypterStore';
import { checkAdmin } from '$lib/server/adminAccess';

function extractClientIp(request: Request, getClientAddress: () => string): string {
  const fwd = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (fwd) return fwd;
  try {
    return getClientAddress();
  } catch {
    return '127.0.0.1';
  }
}

export const GET: RequestHandler = async ({ url }) => {
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 30)));
  const offset = Math.max(0, Number(url.searchParams.get('offset') || 0));
  const data = await getMergedRecords(limit, offset);
  return json(data);
};

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
  const start = Date.now();
  const ip = extractClientIp(request, getClientAddress);

  let body: IngestRecordInput;
  try {
    body = (await request.json()) as IngestRecordInput;
  } catch {
    return json({ error: 'invalid_json', message: 'Request body must be valid JSON.' }, { status: 400 });
  }

  // 1. Strict zero-plaintext contract runs FIRST so plaintext is never processed or stored.
  const forbidden = findForbiddenPlaintextField(body);
  if (forbidden) {
    const rejection = recordContentRejection(forbidden);
    recordApiLog({
      keyId: 'zero-plaintext-guard',
      ownerId: 'system',
      endpoint: '/api/v1/records',
      method: 'POST',
      statusCode: 400,
      responseTimeMs: Math.max(1, Date.now() - start),
      ip
    });
    return json(rejection, { status: 400 });
  }

  // 2. Authenticate via Authorization: Bearer <API_KEY>, X-ChatScan-Key, or Admin key.
  const authHeader = request.headers.get('authorization');
  const chatscanHeader = request.headers.get('x-chatscan-key');
  const token = authHeader?.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : (chatscanHeader || '').trim();

  const isAdmin =
    !token.startsWith('eh_live_') &&
    !token.startsWith('cc_pk_') &&
    !token.startsWith('cc_sk_') &&
    (await checkAdmin(authHeader)) === 200;
  if (!isAdmin) {
    if (!token) {
      return json(
        {
          error: 'unauthorized',
          message:
            'Missing API key. Supply Authorization: Bearer <API_KEY> or X-ChatScan-Key: <API_KEY>.'
        },
        { status: 401 }
      );
    }
    const authRes = validateBearerApiKey(token, ip, '/api/v1/records', 'POST');
    if (!authRes.ok) {
      return json({ error: 'unauthorized', message: authRes.error }, { status: authRes.status });
    }
  } else {
    recordApiLog({
      keyId: 'diraco-admin',
      ownerId: 'admin',
      endpoint: '/api/v1/records',
      method: 'POST',
      statusCode: 201,
      responseTimeMs: Math.max(1, Date.now() - start),
      ip
    });
  }

  // 3. Ingest validated zero-plaintext metadata & emit live SSE event.
  const result = ingestZeroPlaintextRecord(body);
  if (!result.ok) {
    return json(
      { error: result.error, ...(result.details || {}) },
      { status: result.status }
    );
  }

  return json(
    {
      status: 'indexed',
      ref: result.record.ref,
      record: result.record,
      block: result.block,
      anchorPayload: result.anchorPayload
    },
    { status: 201 }
  );
};
