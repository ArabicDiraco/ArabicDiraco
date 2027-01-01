import { json, type RequestHandler } from '@sveltejs/kit';
import { backUp, backupState, setBackupKey } from '$lib/server/backup';
import { sorry } from '$lib/server/sorry';

const state = async () => json(await backupState(), { headers: { 'cache-control': 'no-store' } });

export const GET: RequestHandler = state;

/** `run` makes a backup now. `key` is for whom they are locked from now on: the public part, the secret one stays with the owner. */
export const POST: RequestHandler = async ({ request }) => {
  try {
    const { action, key } = (await request.json()) as { action?: string; key?: string };
    if (action === 'key') await setBackupKey(key ?? '');
    // It can take minutes, so nobody waits for it here.
    else if (action === 'run') void backUp().catch((err) => console.error('[backup]', err));
    else return json({ error: 'Unknown action.' }, { status: 400 });
    return await state();
  } catch (err) {
    return sorry(err);
  }
};
