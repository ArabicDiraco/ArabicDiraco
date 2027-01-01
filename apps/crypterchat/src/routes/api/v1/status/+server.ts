import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getMergedStatus } from '$lib/server/chatscanEngine';

export const GET: RequestHandler = async () => {
  const status = await getMergedStatus();
  return json(status);
};
