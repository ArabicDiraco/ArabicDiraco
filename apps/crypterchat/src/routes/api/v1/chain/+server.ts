import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getMergedStatus } from '$lib/server/chatscanEngine';

export const GET: RequestHandler = async () => {
  const status = await getMergedStatus();
  return json({
    network: status.network,
    chainId: status.chainId,
    backend: status.backend,
    algorithm: status.algorithm,
    height: status.height,
    tipHash: status.tipHash,
    chain: status.chain
  });
};
