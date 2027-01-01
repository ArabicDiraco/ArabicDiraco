import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getRecordByRef } from '$lib/server/chatscanEngine';

export const GET: RequestHandler = async ({ params }) => {
  const ref = `${params.hash}/${params.id}`;
  const record = await getRecordByRef(ref);
  if (!record) {
    return json({ error: 'not_found', ref }, { status: 404 });
  }
  return json({ record });
};
