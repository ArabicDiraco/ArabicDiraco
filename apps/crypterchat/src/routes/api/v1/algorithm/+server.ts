import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { ALLOWED_PROTOCOLS, FORBIDDEN_PLAINTEXT_FIELDS, X11_ROUNDS } from '$lib/server/chatscanEngine';

export const GET: RequestHandler = () => {
  return json({
    algorithm: 'x11',
    rounds: X11_ROUNDS,
    commitmentVersion: 'CS1',
    commitmentFormula:
      'sha256d("chatscan/1:" + chainId + "|" + ciphertextHash + "|" + size + "|" + protocol + "|" + channelHash + "|" + nonce)',
    opReturnBytes: 35,
    opReturnPrefix: 'CS1 (0x435331)',
    protocols: ALLOWED_PROTOCOLS,
    forbiddenFields: FORBIDDEN_PLAINTEXT_FIELDS
  });
};
