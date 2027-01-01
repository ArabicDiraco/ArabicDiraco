import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAdmin } from '$lib/server/adminAccess';
import {
  getLocalChatScanStats,
  getMergedBlocks,
  getMergedRecords,
  getMergedStatus,
  ingestZeroPlaintextRecord,
  recordContentRejection,
  sha256Hex
} from '$lib/server/chatscanEngine';
import { recordApiLog } from '$lib/server/crypterStore';

export const GET: RequestHandler = async ({ request }) => {
  const denied = await requireAdmin(request);
  if (denied) return denied;

  const [status, recData, blocks] = await Promise.all([
    getMergedStatus(),
    getMergedRecords(40, 0),
    getMergedBlocks(20)
  ]);

  return json({
    status,
    records: recData.records,
    blocks,
    stats: getLocalChatScanStats()
  });
};

export const POST: RequestHandler = async ({ request }) => {
  const denied = await requireAdmin(request);
  if (denied) return denied;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action || 'ingest');

  if (action === 'testRejection') {
    const rejection = recordContentRejection('plaintext');
    recordApiLog({
      keyId: 'diraco-admin',
      ownerId: 'admin',
      endpoint: '/api/v1/records',
      method: 'POST',
      statusCode: 400,
      responseTimeMs: 2,
      ip: '127.0.0.1'
    });
    return json({ ok: true, guarded: true, rejection });
  }

  const seed = String(body.seed || `admin-health-check-${Date.now()}`);
  const ciphertextHash =
    typeof body.ciphertextHash === 'string' && /^[0-9a-f]{64}$/i.test(body.ciphertextHash)
      ? body.ciphertextHash.toLowerCase()
      : sha256Hex(seed);
  const channelHash = sha256Hex(`admin-channel:${seed}`);
  const size = Math.max(64, Number(body.size) || 2048);
  const protocol = String(body.protocol || 'C7').toUpperCase();

  const res = ingestZeroPlaintextRecord({
    ciphertextHash,
    size,
    protocol,
    channelHash,
    appVersion: '2.0.14'
  });

  if (!res.ok) {
    return json({ error: res.error, ...(res.details || {}) }, { status: res.status });
  }

  recordApiLog({
    keyId: 'diraco-admin',
    ownerId: 'admin',
    endpoint: '/api/v1/records',
    method: 'POST',
    statusCode: 201,
    responseTimeMs: 4,
    ip: '127.0.0.1'
  });

  return json(
    {
      ok: true,
      record: res.record,
      block: res.block,
      anchorPayload: res.anchorPayload
    },
    { status: 201 }
  );
};
