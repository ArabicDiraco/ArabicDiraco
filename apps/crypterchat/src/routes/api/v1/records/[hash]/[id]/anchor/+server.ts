import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { buildAnchorPayload, getRecordByRef } from '$lib/server/chatscanEngine';

export const GET: RequestHandler = async ({ params }) => {
  const ref = `${params.hash}/${params.id}`;
  const record = await getRecordByRef(ref);
  if (!record) {
    return json({ error: 'not_found', ref }, { status: 404 });
  }
  const commitmentHex = record.commitment.replace(/^CS1:/i, '');
  const payloadHex = `435331${commitmentHex}`;
  const opReturnScriptHex = `6a23${payloadHex}`;
  const computed = buildAnchorPayload({
    ciphertextHash: record.ciphertextHash,
    size: record.size,
    protocol: record.protocol,
    channelHash: record.channelHash
  });
  return json({
    ref: record.ref,
    commitment: record.commitment,
    anchor: record.anchor || null,
    opReturn: {
      version: 'CS1',
      prefixHex: '435331',
      payloadHex,
      scriptHex: opReturnScriptHex,
      byteLength: 35
    },
    formula: computed.formula,
    contentIndexed: false
  });
};
