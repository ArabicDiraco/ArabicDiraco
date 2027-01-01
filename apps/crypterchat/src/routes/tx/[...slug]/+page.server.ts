import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { fetchExplorerRecordByRef } from '$lib/server/explorerClient';

export const load: PageServerLoad = async ({ params }) => {
  const ref = params.slug;
  const record = await fetchExplorerRecordByRef(ref);
  if (!record) throw error(404, 'Transaction record not found');
  const commitmentHex = record.commitment.replace(/^CS1:/i, '');
  const opReturnPayloadHex = `435331${commitmentHex}`;
  const opReturnScriptHex = `6a23${opReturnPayloadHex}`;
  return {
    record,
    opReturn: {
      prefixHex: '435331',
      payloadHex: opReturnPayloadHex,
      scriptHex: opReturnScriptHex,
      byteLength: 35
    }
  };
};
