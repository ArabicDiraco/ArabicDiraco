import { json, type RequestHandler } from '@sveltejs/kit';
import { changeKey } from '$lib/server/care';
import { unlocked } from '$lib/server/cloudCare';
import { keyIds, keyIsBeside } from '$lib/server/vault';

/** The keys that lock the data. The keys themselves never leave the server. */
const state = async () => ({ keys: keyIds().length, newest: keyIds()[0], beside: keyIsBeside(), filesToGo: await unlocked() });

export const GET: RequestHandler = async () => json(await state(), { headers: { 'cache-control': 'no-store' } });

/** A new key for everything, for when somebody may have seen the old one. */
export const POST: RequestHandler = async () => {
  await changeKey();
  return json(await state(), { headers: { 'cache-control': 'no-store' } });
};
