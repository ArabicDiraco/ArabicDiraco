import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
  ALLOWED_PROTOCOLS,
  buildAnchorPayload,
  findForbiddenPlaintextField,
  recordContentRejection,
  type IngestRecordInput
} from '$lib/server/chatscanEngine';

export const POST: RequestHandler = async ({ request }) => {
  let body: IngestRecordInput;
  try {
    body = (await request.json()) as IngestRecordInput;
  } catch {
    return json({ error: 'invalid_json', message: 'Body must be valid JSON.' }, { status: 400 });
  }

  const forbidden = findForbiddenPlaintextField(body);
  if (forbidden) {
    return json(recordContentRejection(forbidden), { status: 400 });
  }

  const ciphertextHash = String(body.ciphertextHash || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(ciphertextHash)) {
    return json(
      { error: 'invalid_ciphertext_hash', message: 'ciphertextHash must be 64 hex characters.' },
      { status: 400 }
    );
  }

  const size = Number(body.size);
  if (!Number.isFinite(size) || size <= 0) {
    return json(
      { error: 'invalid_size', message: 'size must be a positive integer byte count.' },
      { status: 400 }
    );
  }

  const protocol = String(body.protocol || 'C7').trim().toUpperCase();
  if (!ALLOWED_PROTOCOLS[protocol]) {
    return json(
      {
        error: 'invalid_protocol',
        message: `protocol must be one of: ${Object.keys(ALLOWED_PROTOCOLS).join(', ')}`
      },
      { status: 400 }
    );
  }

  const anchorPayload = buildAnchorPayload({
    ciphertextHash,
    size: Math.round(size),
    protocol,
    channelHash: body.channelHash ? String(body.channelHash) : undefined,
    nonce: body.nonce ? String(body.nonce) : undefined
  });

  return json(anchorPayload);
};
